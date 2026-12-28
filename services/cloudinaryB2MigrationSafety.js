const { URL } = require("node:url");
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const DEFAULT_MAX_BYTES = 40 * 1024 * 1024;
const ALLOWED_MEDIA_TYPES = /^(application\/pdf|image\/(?:jpeg|png|webp|gif|avif)|audio\/(?:mpeg|mp4|ogg|wav|webm|x-m4a)|video\/(?:mp4|webm|quicktime))$/i;

/**
 * Accept only HTTPS Cloudinary delivery URLs on the canonical delivery host.
 * The downloader must use redirect: "manual" and reject every redirect.
 */
function validateCloudinaryDeliveryUrl(value) {
    if (typeof value !== "string" || value.length > 4096) {
        throw new Error("Invalid Cloudinary media URL.");
    }
    let url;
    try {
        url = new URL(value);
    } catch (_) {
        throw new Error("Invalid Cloudinary media URL.");
    }
    if (
        url.protocol !== "https:" ||
        url.hostname.toLowerCase() !== "res.cloudinary.com" ||
        url.port ||
        url.username ||
        url.password ||
        !url.pathname.startsWith("/") ||
        url.pathname.includes("/../") ||
        url.pathname.includes("\\")
    ) {
        throw new Error("Cloudinary media URL is not an approved delivery URL.");
    }
    return url;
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
    const contentType = String(headers.get("content-type") || "")
        .split(";")[0].trim().toLowerCase();
    if (!ALLOWED_MEDIA_TYPES.test(contentType)) {
        throw new Error("Cloudinary returned an unsupported media type.");
    }
    return { contentLength, contentType };
}

/**
 * Download one approved Cloudinary object with redirects disabled and a hard
 * streamed byte cap. The caller must verify the returned digest before upload.
 */
async function downloadCloudinaryMedia(value, options = {}) {
    const maxBytes = Number.isSafeInteger(options.maxBytes) && options.maxBytes > 0
        ? Math.min(options.maxBytes, DEFAULT_MAX_BYTES)
        : DEFAULT_MAX_BYTES;
    const url = validateCloudinaryDeliveryUrl(value);
    const fetchImpl = options.fetchImpl || fetch;
    const response = await fetchImpl(url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(30000)
    });
    if (response.status >= 300 && response.status < 400) {
        throw new Error("Cloudinary redirects are not permitted during migration.");
    }
    if (!response.ok) {
        throw new Error("Cloudinary download failed with status " + response.status + ".");
    }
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
    } finally {
        reader.releaseLock();
    }
    if (total === 0) throw new Error("Cloudinary returned an empty media file.");
    if (metadata.contentLength !== null && metadata.contentLength !== total) {
        throw new Error("Cloudinary media length did not match Content-Length.");
    }
    const buffer = Buffer.concat(chunks, total);
    const digest = require("node:crypto").createHash("sha256").update(buffer).digest("hex");
    return { buffer, contentType: metadata.contentType, bytes: total, sha256: digest };
}



/**
 * Stream one Cloudinary object to a private temporary file. The returned
 * cleanup function is idempotent; callers must invoke it in finally.
 */
async function downloadCloudinaryMediaToTemp(value, options = {}) {
    const maxBytes = Number.isSafeInteger(options.maxBytes) && options.maxBytes > 0
        ? Math.min(options.maxBytes, DEFAULT_MAX_BYTES) : DEFAULT_MAX_BYTES;
    const url = validateCloudinaryDeliveryUrl(value);
    const fetchImpl = options.fetchImpl || fetch;
    const response = await fetchImpl(url, {
        method: "GET", redirect: "manual", signal: AbortSignal.timeout(30000)
    });
    if (response.status >= 300 && response.status < 400) {
        throw new Error("Cloudinary redirects are not permitted during migration.");
    }
    if (!response.ok) {
        const pathParts = url.pathname.split("/").filter(Boolean);
        const resourceType = ["image", "video", "raw"].includes(pathParts[1]) ? pathParts[1] : "unknown";
        const deliveryType = ["upload", "private", "authenticated", "fetch"].includes(pathParts[2]) ? pathParts[2] : "unknown";
        const providerCode = String(response.headers.get("x-cld-error") || "").replace(/[\r\n]/g, " ").slice(0, 120);
        const authChallenge = response.headers.has("www-authenticate") ? "present" : "absent";
        throw new Error(
            "Cloudinary download failed with status " + response.status +
            " (resource_type=" + resourceType +
            ", delivery_type=" + deliveryType +
            ", x_cld_error=" + (providerCode || "absent") +
            ", www_authenticate=" + authChallenge + ")."
        );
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
        if (metadata.contentLength !== null && metadata.contentLength !== total) {
            throw new Error("Cloudinary media length did not match Content-Length.");
        }
        return { filePath, tempDir, contentType: metadata.contentType, bytes: total, sha256: hash.digest("hex"), cleanup };
    } catch (error) {
        await cleanup().catch(() => {});
        throw error;
    }
}

module.exports = {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    validateMediaResponse,
    downloadCloudinaryMedia,
    downloadCloudinaryMediaToTemp,
    verifyB2Copy
};
