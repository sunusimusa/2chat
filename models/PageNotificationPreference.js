const mongoose = require("mongoose");

const pageNotificationPreferenceSchema = new mongoose.Schema({
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: "Page", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    enabled: { type: Boolean, default: true }
}, { timestamps: true });

pageNotificationPreferenceSchema.index({ pageId: 1, userId: 1 }, { unique: true });
module.exports = mongoose.model("PageNotificationPreference", pageNotificationPreferenceSchema);
