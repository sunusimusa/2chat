const multer = require("multer");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

// Shorts use disk-backed temporary storage so a 100MB upload does not
// occupy the Node.js process heap while it is being received.
const storage = multer.diskStorage({
    destination: (_req, _file, callback) => {
        callback(null, os.tmpdir());
    },
    filename: (_req, file, callback) => {
        const extension = path.extname(file.originalname || "").toLowerCase();
        const safeExtension = /^\\.[a-z0-9]{1,8}$/.test(extension)
            ? extension
            : ".upload";
        callback(null, "2chat-short-" + crypto.randomUUID() + safeExtension);
    }
});

module.exports = multer({
    storage,
    limits: {
        fileSize: 100 * 1024 * 1024,
        files: 1
    },
    fileFilter: (_req, file, callback) => {
        if (file.mimetype && file.mimetype.startsWith("video/")) {
            return callback(null, true);
        }
        return callback(new Error("Unsupported file type"));
    }
});
