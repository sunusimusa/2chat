"use strict";

const MAX_STATUS_MEDIA_BYTES = 10 * 1024 * 1024;

const SIGNATURES = {
  "image/jpeg": bytes => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": bytes => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/gif": bytes => bytes.length >= 6 && ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString("ascii")),
  "image/webp": bytes => bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP",
  "video/mp4": bytes => bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp",
  "video/webm": bytes => bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
};

function validateStatusMedia(media, mediaType, maxBytes = MAX_STATUS_MEDIA_BYTES) {
  if (typeof media !== "string" || !media) return { valid: false, error: "Status media is required." };
  const match = /^data:(image\/(?:jpeg|png|gif|webp)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/]*={0,2})$/.exec(media);
  if (!match) return { valid: false, error: "Status media must be a supported base64 data URI." };

  const mimeType = match[1];
  const payload = match[2];
  if ((mediaType === "image" && !mimeType.startsWith("image/")) ||
      (mediaType === "video" && !mimeType.startsWith("video/"))) {
    return { valid: false, error: "Status media type does not match its content." };
  }
  if (!payload || payload.length % 4 !== 0) return { valid: false, error: "Status media payload is malformed." };

  const bytes = Buffer.from(payload, "base64");
  if (!bytes.length || bytes.length > maxBytes) return { valid: false, error: "Status media must be between 1 byte and 10 MB." };
  if (bytes.toString("base64") !== payload) return { valid: false, error: "Status media payload is malformed." };
  if (!SIGNATURES[mimeType](bytes)) return { valid: false, error: "Status media signature does not match its declared format." };
  return { valid: true, mimeType, byteLength: bytes.length };
}

module.exports = { MAX_STATUS_MEDIA_BYTES, validateStatusMedia };
