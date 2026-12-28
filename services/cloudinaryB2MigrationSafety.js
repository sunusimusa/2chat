const { URL } = require("node:url");
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const DEFAULT_MAX_BYTES = 40 * 1024 * 1024;
const ALLOWED_MEDIA_TYPES = /^(application\\/pdf|image\\/(?:jpeg|png|webp|gif|avif)|audio\\/(?:mpeg|mp4|ogg|wav|webm|x-m4a)|video\\/(?:mp4|webm|quicktime))$/i;

function validateCloudinaryDeliveryUrl(value) {
    if (typeof value !== "string" || value.length > 4096) throw new Error("Invalid Cloudinary media URL.");
    let url;
    try { url = new URL(value); } catch (_) { throw new Error("Invalid Cloudinary media URL."); }
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "res.cloudinary.com" ||
        url.port || url.username || url.password || !url.pathname.startsWith("/") ||
        url.pathname.includes("/../") || url.pathname.includes("\\\\")) {
        throw new Error("Cloudinary media URL is not an approved delivery URL.");
    }
    return url;
}

/** Build a short-lived, SDK-signed URL for private/authenticated legacy assets. */
function createAuthenticatedCloudinaryDownloadUrl(sourceUrl, options = {}) {
    const url = validateCloudinaryDeliveryUrl(sourceUrl);
    const parts = url.pathname.split("/").filter(Boolean);
    const resourceType = parts[1];
    const deliveryType = parts[2];
    if (!["image", "video", "raw"].includes(resourceType) ||
        !["private", "authenticated"].includes(deliveryType)) {
        throw new Error("Cloudinary asset is not a supported private delivery URL.");
    }
    let assetParts = parts.slice(3);
    if (assetParts[0] && /^v\\d+$/.test(assetParts[0])) assetParts = assetParts.slice(1);
    if (!assetParts.length) throw new Error("Cloudinary private asset identifier is missing.");
    const filename = assetParts[assetParts.length - 1];
    const dot = filename.lastIndexOf(".");
    const format = dot > 0 ? filename.slice(dot + 1) : undefined;
    if (dot > 0) assetParts[assetParts.length - 1] = filename.slice(0, dot);
    const publicId = assetParts.join("/");
    if (!publicId || publicId.length > 1024) throw new Error("Cloudinary private asset identifier is invalid.");

    const cloudinary = options.cloudinary || require("../config/cloudinary");
    const expiresAt = Math.floor(Date.now() / 1000) + 5 * 60;
    const signedUrl = cloudinary.utils.private_download_url(publicId, format, {
        resource_type: resourceType,
        type: deliveryType,
        expires_at: expiresAt
    });
    const signed = new URL(signedUrl);
    if (signed.protocol !== "https:" ||
        !["api.cloudinary.com", "res.cloudinary.com"].includes(signed.hostname.toLowerCase()) ||
        signed.port || signed.username || signed.password) {
        throw new Error("Cloudinary SDK returned an untrusted private download URL.");
    }
    return signed;
}

function verifyB2Copy(expected, actual) {
    if (!expected || !actual ||
        !Number.isSafeInteger(expected.bytes) || expected.bytes <= 0 ||
        typeof expected.contentType !== "string" || !expected.contentType ||
        !/^[a-f0-9]{64}$/.test(expected.sha256) ||
        actual.bytes !== expected.bytes ||
        String(actual.contentType || "").toLowerCase() !== expected.contentType.toLowerCase() ||
        String(actual.sha256 || "").toLowerCase() !== expected.sha256) {
        throw new Error("B2 object verification did not match the uploaded media.");
    }
    return true;
}

function validateMediaResponse(headers, maxBytes = DEFAULT_MAX_BYTES) {
    const rawLength = headers.get("content-length");
    const contentLength = rawLength === null ? null : Number(rawLength);
    if (contentLength !== null && (!Number.isSafeInteger(contentLength) || contentLength < 0 || contentLength > maxBytes)) {
        throw new Error("Cloudinary media exceeds the migration size limit.");
    }
    const contentType = String(headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_MEDIA_TYPES.test(contentType)) throw new Error("Cloudinary returned an unsupported media type.");
    return { contentLength, contentType };
}

async function fetchCloudinarySource(url, fetchImpl) {
    return fetchImpl(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(30000) });
}

async function resolveCloudinaryResponse(sourceUrl, options = {}) {
    const url = validateCloudinaryDeliveryUrl(sourceUrl);
    const fetchImpl = options.fetchImpl || fetch;
    let response = await fetchCloudinarySource(url, fetchImpl);
    const parts = url.pathname.split("/").filter(Boolean);
    const deliveryType = parts[2];
    if ((response.status === 401 || response.status === 403) &&
        ["private", "authenticated"].includes(deliveryType)) {
        const makeSignedUrl = options.createAuthenticatedDownloadUrl || createAuthenticatedCloudinaryDownloadUrl;
        const signedUrl = await makeSignedUrl(sourceUrl, { cloudinary: options.cloudinary });
        response = await fetchCloudinarySource(signedUrl, fetchImpl);
    }
    return { response, url, deliveryType };
}

async function downloadCloudinaryMedia(value, options = {}) {
    const maxBytes = Number.isSafeInteger(options.maxBytes) && options.maxBytes > 0
        ? Math.min(options.maxBytes, DEFAULT_MAX_BYTES) : DEFAULT_MAX_BYTES;
    const { response, deliveryType } = await resolveCloudinaryResponse(value, options);
    if (response.status >= 300 && response.status < 400) throw new Error("Cloudinary redirects are not permitted during migration.");
    if (!response.ok) throw new Error("Cloudinary download failed with status " + response.status + " (delivery_type=" + deliveryType + ").");
    const metadata = validateMediaResponse(response.headers, maxBytes);
    if (!response.body) throw new Error("Cloudinary returned an empty response body.");
    const chunks = [];
    let total = 0;
    const reader = response.body.getReader();
    try {
        while (true) {
            const { done, value: chunk } = await reader.read();
            if (done) break;
            total += chunk.byteLength;
            if (total > maxBytes) {
                await reader.cancel().catch(() => {});
                throw new Error("Cloudinary media exceeds the migration size limit.");
            }
            chunks.push(Buffer.from(chunk));
        }
    } finally { reader.releaseLock(); }
    if (total === 0) throw new Error("Cloudinary returned an empty media file.");
    if (metadata.contentLength !== null && metadata.contentLength !== total) throw new Error("Cloudinary media length did not match Content-Length.");
    const buffer = Buffer.concat(chunks, total);
    const digest = crypto.createHash("sha256").update(buffer).digest("hex");
    return { buffer, contentType: metadata.contentType, bytes: total, sha256: digest };
}

/** Stream one Cloudinary object to a private temporary file. */
async function downloadCloudinaryMediaToTemp(value, options = {}) {
    const maxBytes = Number.isSafeInteger(options.maxBytes) && options.maxBytes > 0
        ? Math.min(options.maxBytes, DEFAULT_MAX_BYTES) : DEFAULT_MAX_BYTES;
    const { response, deliveryType } = await resolveCloudinaryResponse(value, options);
    if (response.status >= 300 && response.status < 400) throw new Error("Cloudinary redirects are not permitted during migration.");
    if (!response.ok) {
        const providerCode = String(response.headers.get("x-cld-error") || "").replace(/[\\r\\n]/g, " ").slice(0, 120);
        const authChallenge = response.headers.has("www-authenticate") ? "present" : "absent";
        throw new Error("Cloudinary download failed with status " + response.status +
            " (delivery_type=" + deliveryType + ", x_cld_error=" + (providerCode || "absent") +
            ", www_authenticate=" + authChallenge + ").");
    }
    const metadata = validateMediaResponse(response.headers, maxBytes);
    if (!response.body) throw new Error("Cloudinary returned an empty response body.");
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "2chat-cloudinary-migration-"));
    const filePath = path.join(tempDir, "media.bin");
    let cleaned = false;
    const cleanup = async () => {
        if (cleaned) return;
        cleaned = true;
        await fsp.rm(tempDir, { recursive: true, force: true });
    };
    let total = 0;
    const hash = crypto.createHash("sha256");
    const meter = new Transform({
        transform(chunk, encoding, callback) {
            total += chunk.length;
            if (total > maxBytes) return callback(new Error("Cloudinary media exceeds the migration size limit."));
            hash.update(chunk);
            callback(null, chunk);
        }
    });
    try {
        await pipeline(Readable.fromWeb(response.body), meter, fs.createWriteStream(filePath, { flags: "wx", mode: 0o600 }));
        if (total === 0) throw new Error("Cloudinary returned an empty media file.");
        if (metadata.contentLength !== null && metadata.contentLength !== total) throw new Error("Cloudinary media length did not match Content-Length.");
        return { filePath, tempDir, contentType: metadata.contentType, bytes: total, sha256: hash.digest("hex"), cleanup };
    } catch (error) {
        await cleanup().catch(() => {});
        throw error;
    }
}

module.exports = {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    createAuthenticatedCloudinaryDownloadUrl,
    validateMediaResponse,
    downloadCloudinaryMedia,
    downloadCloudinaryMediaToTemp,
    verifyB2Copy
};
