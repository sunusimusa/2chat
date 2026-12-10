const mongoose = require("mongoose");

const adminAuditLogSchema = new mongoose.Schema({
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: { type: String, required: true, trim: true, maxlength: 100, index: true },
    targetType: { type: String, required: true, trim: true, maxlength: 50, index: true },
    targetId: { type: String, default: "", maxlength: 100, index: true },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    reason: { type: String, default: "", maxlength: 1000 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: "", maxlength: 100 },
    userAgent: { type: String, default: "", maxlength: 300 }
}, { timestamps: true });

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ actorId: 1, createdAt: -1 });

module.exports = mongoose.model("AdminAuditLog", adminAuditLogSchema);
