const mongoose = require("mongoose");

const pagePostCommentSchema = new mongoose.Schema({
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "PagePost", required: true, index: true },
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: "Page", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    text: { type: String, trim: true, required: true, maxlength: 2000 },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "PagePostComment", default: null, index: true },
    status: { type: String, enum: ["visible", "removed"], default: "visible", index: true }
}, { timestamps: true });

pagePostCommentSchema.index({ postId: 1, status: 1, createdAt: 1 });
module.exports = mongoose.model("PagePostComment", pagePostCommentSchema);
