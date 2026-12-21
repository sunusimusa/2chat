const { fileTypeFromBuffer } = require("file-type");

const ALLOWED_MIME_TYPES = Object.freeze({
    image: new Set([
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    ]),
    post: null,
    voice: new Set([
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
        "audio/mpeg",
        "audio/wav",
        "audio/x-wav",
        "video/webm",
        "video/mp4"
    ])
});

function isDeclaredMimeCompatible(kind, declaredMime, detectedMime) {
    if (declaredMime === detectedMime) return true;
    if (kind === "voice" && (
        (declaredMime === "audio/webm" && detectedMime === "video/webm") ||
        (declaredMime === "audio/mp4" && detectedMime === "video/mp4")
    )) return true;
    return false;
}

function validateMediaUpload(kind) {
    const allowed = ALLOWED_MIME_TYPES[kind];

    if (!(kind === "post" || allowed instanceof Set)) {
        throw new TypeError("Unsupported media validation profile.");
    }

    return async function validateUploadedMedia(req, res, next) {
        try {
            if (kind === "post" && !req.file) {
                return next();
            }

            if (!req.file || !Buffer.isBuffer(req.file.buffer) || req.file.buffer.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "A valid media file is required."
                });
            }

            const detected = await fileTypeFromBuffer(req.file.buffer);

            if (
                !detected ||
                !(kind === "post"
                    ? (detected.mime.startsWith("image/") || detected.mime.startsWith("video/"))
                    : allowed.has(detected.mime)) ||
                !isDeclaredMimeCompatible(kind, req.file.mimetype, detected.mime)
            ) {
                return res.status(400).json({
                    success: false,
                    message: kind === "image"
                        ? "Invalid image. Upload a genuine JPG, PNG, WEBP or GIF file."
                        : kind === "post"
                            ? "Invalid post media. Upload a genuine supported image or video."
                            : "Invalid voice recording. Upload a supported audio recording."
                });
            }

            req.validatedMedia = {
                kind,
                mime: detected.mime,
                extension: detected.ext
            };

            return next();
        } catch (error) {
            console.error("MEDIA SIGNATURE VALIDATION ERROR:", error);
            return res.status(500).json({
                success: false,
                message: "Unable to validate the uploaded media."
            });
        }
    };
}

module.exports = {
    validateImageUpload: validateMediaUpload("image"),
    validateVoiceUpload: validateMediaUpload("voice"),
    validatePostMediaUpload: validateMediaUpload("post")
};
