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
        "audio/x-wav"
    ])
});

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
                detected.mime !== req.file.mimetype
            ) {
                return res.status(400).json({
                    success: false,
                    message: kind === "image"
                        ? "Invalid image. Upload a genuine JPG, PNG, WEBP or GIF file."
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
