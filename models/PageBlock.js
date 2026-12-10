const mongoose = require("mongoose");

const pageBlockSchema = new mongoose.Schema({
    pageId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Page",
        required: true,
        index: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    blockedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    reason: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },
    isActive: {
        type: Boolean,
        default: true,
        index: true
    },
    blockedAt: {
        type: Date,
        default: Date.now
    },
    unblockedAt: {
        type: Date,
        default: null
    },
    unblockedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    }
}, { timestamps: true });

pageBlockSchema.index({ pageId: 1, userId: 1 }, { unique: true });
pageBlockSchema.index({ pageId: 1, isActive: 1, createdAt: -1 });

module.exports = mongoose.model("PageBlock", pageBlockSchema);
