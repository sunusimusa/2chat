const mongoose = require("mongoose");

const pageSchema = new mongoose.Schema({
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 2,
        maxlength: 80
    },
    username: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        minlength: 3,
        maxlength: 30,
        match: /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])$/
    },
    category: {
        type: String,
        required: true,
        trim: true,
        maxlength: 60
    },
    description: {
        type: String,
        trim: true,
        maxlength: 2000,
        default: ""
    },
    avatar: {
        type: String,
        trim: true,
        maxlength: 2048,
        default: ""
    },
    cover: {
        type: String,
        trim: true,
        maxlength: 2048,
        default: ""
    },
    website: {
        type: String,
        trim: true,
        maxlength: 2048,
        default: ""
    },
    pageStatus: {
        type: String,
        enum: ["active", "suspended", "deleted"],
        default: "active",
        index: true
    },
    verificationStatus: {
        type: String,
        enum: ["not_applied", "pending", "approved", "rejected"],
        default: "not_applied",
        index: true
    },
    verificationReason: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ""
    },
    verificationLinks: {
        type: [{ type: String, trim: true, maxlength: 2048 }],
        default: [],
        validate: value => value.length <= 5
    },
    verificationSubmittedAt: { type: Date, default: null },
    verificationReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verificationReviewedAt: { type: Date, default: null },
    verificationReviewNote: { type: String, trim: true, maxlength: 500, default: "" },
    suspendedReason: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ""
    },
    suspendedUntil: {
        type: Date,
        default: null
    },
    deletedAt: {
        type: Date,
        default: null
    },
    followersCount: {
        type: Number,
        min: 0,
        default: 0
    }
}, { timestamps: true });

pageSchema.index({ username: 1 }, { unique: true });
pageSchema.index({ ownerId: 1, pageStatus: 1, createdAt: -1 });

module.exports = mongoose.model("Page", pageSchema);
