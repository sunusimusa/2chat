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

module.exports = {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    validateMediaResponse
};
