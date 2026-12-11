const mongoose = require("mongoose");

const pagePostSchema = new mongoose.Schema({
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: "Page", required: true, index: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    text: { type: String, trim: true, maxlength: 5000, default: "" },
    mediaUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    mediaType: { type: String, enum: ["none", "image", "video"], default: "none" },
    likes: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }], default: [] },
    commentCount: { type: Number, min: 0, default: 0 },
    shareCount: { type: Number, min: 0, default: 0 },
    pinnedAt: { type: Date, default: null },
    status: { type: String, enum: ["published", "removed"], default: "published", index: true }
}, { timestamps: true });

pagePostSchema.index({ pageId: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model("PagePost", pagePostSchema);
