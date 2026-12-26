const { URL } = require("node:url");

const DEFAULT_MAX_BYTES = 40 * 1024 * 1024;
const ALLOWED_MEDIA_TYPES = /^(image\/(?:jpeg|png|webp|gif|avif)|audio\/(?:mpeg|mp4|ogg|wav|webm|x-m4a)|video\/(?:mp4|webm|quicktime))$/i;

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


module.exports = {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    validateMediaResponse,
    downloadCloudinaryMedia,
    verifyB2Copy
};
