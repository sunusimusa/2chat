"use strict";

const mongoose = require("mongoose");

const expertProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
  category: {
    type: String, required: true,
    enum: ["technology", "business", "education", "career", "creator", "health", "personal_growth", "other"],
    index: true
  },
  skills: { type: [{ type: String, trim: true, minlength: 2, maxlength: 60 }], required: true, validate: value => value.length >= 1 && value.length <= 20 },
  description: { type: String, required: true, trim: true, minlength: 20, maxlength: 1200 },
  experienceLevel: { type: String, enum: ["beginner", "intermediate", "advanced", "professional"], required: true },
  experienceYears: { type: Number, min: 0, max: 60, default: 0 },
  languages: { type: [{ type: String, enum: ["ha", "en", "ar", "fr", "es", "pt", "other"] }], default: [], validate: value => value.length <= 8 },
  teachingLevels: { type: [{ type: String, enum: ["beginner", "intermediate", "advanced"] }], default: ["beginner"], validate: value => value.length <= 3 },
  serviceMode: { type: String, enum: ["free", "paid", "both"], default: "free", index: true },
  priceAmount: { type: Number, min: 0, max: 100000000, default: null },
  priceCurrency: { type: String, enum: ["NGN"], default: "NGN" },
  availability: { type: String, enum: ["flexible", "weekdays", "weekends", "evenings", "not_specified"], default: "not_specified" },
  status: { type: String, enum: ["active", "paused"], default: "active", index: true },
  verificationStatus: { type: String, enum: ["unverified", "pending", "verified", "rejected"], default: "unverified", index: true },
  verificationRequest: {
    fullName: { type: String, trim: true, maxlength: 120, default: "" },
    credentials: { type: String, trim: true, maxlength: 1500, default: "" },
    evidenceUrl: { type: String, trim: true, maxlength: 500, default: "" },
    evidenceDocuments: { type: [{ name: { type: String, trim: true, maxlength: 160 }, secureUrl: { type: String, required: true, maxlength: 1000 }, storageKey: { type: String, default: "", maxlength: 500 }, publicId: { type: String, default: "", maxlength: 300 }, format: { type: String, enum: ["pdf", "jpg", "jpeg", "png", "webp"], required: true }, bytes: { type: Number, min: 1, max: 5242880, required: true }, uploadedAt: { type: Date, default: Date.now } }], default: [], validate: value => value.length <= 5 },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewNote: { type: String, trim: true, maxlength: 500, default: "" }
  }
}, { timestamps: true });

expertProfileSchema.index({ status: 1, category: 1, updatedAt: -1 });
expertProfileSchema.index({ skills: 1, status: 1 });

module.exports = mongoose.model("ExpertProfile", expertProfileSchema);
