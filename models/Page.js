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
    website: { type: String, trim: true, maxlength: 2048, default: "" },
    contactEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    phone: { type: String, trim: true, maxlength: 40, default: "" },
    country: { type: String, trim: true, maxlength: 80, default: "" },
    city: { type: String, trim: true, maxlength: 100, default: "" },
    address: { type: String, trim: true, maxlength: 250, default: "" },
    socialLinks: {
        facebook: { type: String, trim: true, maxlength: 2048, default: "" },
        instagram: { type: String, trim: true, maxlength: 2048, default: "" },
        tiktok: { type: String, trim: true, maxlength: 2048, default: "" },
        youtube: { type: String, trim: true, maxlength: 2048, default: "" }
    },
    actionButton: {
        type: String,
        enum: ["none", "visit_website", "email", "call"],
        default: "none"
    },
    pageStatus: {
        type: String,
        enum: ["active", "suspended", "deleted"],
        default: "active",
        index: true
    },
    // Owner opt-in: display a separate "Managed by a verified account" note.
    // This never grants the Page its own verification badge.
    showVerifiedOwnerAssociation: {
        type: Boolean,
        default: false
    },
    verificationStatus: {
        type: String,
        enum: ["not_applied", "pending", "payment_pending", "approved", "rejected"],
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
    verificationExpiresAt: { type: Date, default: null },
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
