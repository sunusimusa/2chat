const mongoose = require("mongoose");

const pageFollowSchema = new mongoose.Schema({
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: "Page", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

pageFollowSchema.index({ pageId: 1, userId: 1 }, { unique: true });
pageFollowSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("PageFollow", pageFollowSchema);
