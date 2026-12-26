const multer = require("multer");

const storage = multer.memoryStorage();

// Keep regular post/chat media uploads bounded to 40 MB per file.
const MAX_MEDIA_FILE_SIZE = 40 * 1024 * 1024;

const upload = multer({
    storage,
    limits: {
        fileSize: MAX_MEDIA_FILE_SIZE,
        files: 5
    },
    fileFilter: (req, file, cb) => {
        if (
            file.mimetype.startsWith("video/") ||
            file.mimetype.startsWith("image/") ||
            file.mimetype.startsWith("audio/")
        ) {
            return cb(null, true);
        }
        return cb(new Error("Unsupported file type"));
    }
});

module.exports = upload;
