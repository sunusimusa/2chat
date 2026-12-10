const mongoose = require("mongoose");

const pageReportSchema = new mongoose.Schema({
    pageId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Page",
        required: true,
        index: true
    },
    reportedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    reason: {
        type: String,
        enum: [
            "impersonation",
            "scam_fraud",
            "harassment",
            "hate_speech",
            "spam",
            "sexual_content",
            "violence_threats",
            "child_safety",
            "copyright_trademark",
            "other"
        ],
        required: true
    },
    description: {
        type: String,
        trim: true,
        maxlength: 2000,
        default: ""
    },
    status: {
        type: String,
        enum: ["pending", "reviewed", "action_taken", "dismissed"],
        default: "pending",
        index: true
    },
    adminNote: {
        type: String,
        trim: true,
        maxlength: 2000,
        default: ""
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    reviewedAt: {
        type: Date,
        default: null
    },
    actionHistory: [{
        action: {
            type: String,
            enum: ["page_warned", "page_suspended", "page_restored", "report_dismissed"],
            required: true
        },
        reason: {
            type: String,
            trim: true,
            maxlength: 1000,
            required: true
        },
        performedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    }]
}, { timestamps: true });

pageReportSchema.index({ status: 1, createdAt: -1 });
pageReportSchema.index(
    { pageId: 1, reportedBy: 1, status: 1 },
    { partialFilterExpression: { status: { $in: ["pending", "reviewed"] } } }
);

module.exports = mongoose.model("PageReport", pageReportSchema);
