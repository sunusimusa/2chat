const { writeAdminAuditLog } = require("../utils/adminAudit");
const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const Application = require("../models/VerifiedBadgeApplication");
const Payment = require("../models/VerifiedBadgePayment");
const {
    initializePaystackTransaction,
    verifyPaystackTransaction
} = require("../services/paystackService");

const MONTHLY_PRICE = 2500;

function getLegacyCutoff() {
    const raw = process.env.VERIFIED_BADGE_LEGACY_CUTOFF_AT;
    if (!raw) return null;
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
}

function isLegacyAccount(user) {
    const cutoff = getLegacyCutoff();
    return Boolean(cutoff && user.createdAt && user.createdAt < cutoff);
}

function publicStatus(user, application) {
    const legacy = isLegacyAccount(user);
    const active = user.verifiedBadgeStatus === "approved" &&
        (legacy || (user.verifiedBadgeExpiresAt && user.verifiedBadgeExpiresAt > new Date()));
    return {
        eligibleForLegacyFree: legacy,
        plan: legacy ? "legacy_free_forever" : "monthly",
        price: legacy ? 0 : MONTHLY_PRICE,
        currency: "NGN",
        badgeActive: Boolean(active),
        verificationStatus: application?.status || user.verifiedBadgeStatus || "not_applied",
        expiresAt: legacy ? null : (user.verifiedBadgeExpiresAt || null),
        paymentRequired: !legacy
    };
}

exports.getStatus = async (req, res) => {
    try {
        const [user, application] = await Promise.all([
            User.findById(req.user._id),
            Application.findOne({ userId: req.user._id }).select("status reviewNote")
        ]);
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        return res.json({ success: true, verifiedBadge: publicStatus(user, application), reviewNote: application?.reviewNote || "" });
    } catch (error) {
        console.error("VERIFIED BADGE STATUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load verified badge status." });
    }
};

exports.submitApplication = async (req, res) => {
    try {
        const fullName = String(req.body.fullName || "").trim();
        const reason = String(req.body.reason || "").trim();
        const publicLinks = Array.isArray(req.body.publicLinks)
            ? req.body.publicLinks.map(v => String(v).trim()).filter(Boolean).slice(0, 5)
            : [];
        if (fullName.length < 3 || reason.length < 20) {
            return res.status(400).json({ success: false, message: "Enter your full name and a verification explanation of at least 20 characters." });
        }
        for (const link of publicLinks) {
            let parsed;
            try { parsed = new URL(link); } catch (_) {
                return res.status(400).json({ success: false, message: "Each public link must be a valid URL." });
            }
            if (!["http:", "https:"].includes(parsed.protocol)) {
                return res.status(400).json({ success: false, message: "Only HTTP or HTTPS links are accepted." });
            }
        }
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        const existing = await Application.findOne({ userId: user._id });
        if (existing?.status === "pending") {
            return res.status(409).json({ success: false, message: "Your application is already under review." });
        }
        const application = await Application.findOneAndUpdate(
            { userId: user._id },
            { $set: { fullName, reason, publicLinks, status: "pending", reviewedBy: null, reviewedAt: null, reviewNote: "" } },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        user.verifiedBadgeStatus = "pending";
        await user.save();
        return res.status(201).json({ success: true, message: "Verification application submitted.", application: { status: application.status } });
    } catch (error) {
        console.error("VERIFIED BADGE APPLICATION ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not submit verification application." });
    }
};

exports.initializePayment = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select("email username createdAt verifiedBadgeStatus verifiedBadgeExpiresAt");
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        if (isLegacyAccount(user)) return res.status(400).json({ success: false, message: "Legacy accounts receive the verified badge free forever; payment is not required." });
        const application = await Application.findOne({ userId: user._id });
        if (!application || application.status !== "approved" || user.verifiedBadgeStatus !== "approved") {
            return res.status(403).json({ success: false, message: "Your identity verification must be approved before payment." });
        }
        if (user.verifiedBadgeExpiresAt && user.verifiedBadgeExpiresAt > new Date()) {
            return res.status(409).json({ success: false, message: "Your verified badge subscription is already active.", expiresAt: user.verifiedBadgeExpiresAt });
        }
        if (!user.email) return res.status(400).json({ success: false, message: "A verified account email is required for Paystack." });
        if (!process.env.VERIFIED_BADGE_CALLBACK_URL) {
            return res.status(503).json({ success: false, message: "Verified Badge payment callback is not configured yet." });
        }

        const reference = "2CHAT-VERIFIED-" + Date.now() + "-" + crypto.randomBytes(5).toString("hex").toUpperCase();
        const payment = await Payment.create({ userId: user._id, reference, amount: MONTHLY_PRICE, currency: "NGN", status: "pending" });
        const checkout = await initializePaystackTransaction({
            email: user.email,
            amount: MONTHLY_PRICE,
            currency: "NGN",
            reference,
            callbackUrl: process.env.VERIFIED_BADGE_CALLBACK_URL,
            metadata: { purpose: "verified_badge_subscription", userId: String(user._id), paymentId: String(payment._id) }
        });
        payment.authorizationUrl = checkout.authorization_url;
        await payment.save();
        return res.status(201).json({ success: true, payment: { reference, authorizationUrl: checkout.authorization_url, amount: MONTHLY_PRICE, currency: "NGN", provider: "paystack" } });
    } catch (error) {
        console.error("VERIFIED BADGE INITIALIZE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not initialize Paystack payment." });
    }
};

exports.verifyPayment = async (req, res) => {
    try {
        const reference = String(req.body.reference || "").trim();
        if (!reference) return res.status(400).json({ success: false, message: "Payment reference is required." });
        const payment = await Payment.findOne({ reference, userId: req.user._id });
        if (!payment) return res.status(404).json({ success: false, message: "Verified badge payment not found." });
        if (payment.status === "paid") return res.json({ success: true, message: "Payment already verified.", expiresAt: payment.periodEndsAt });

        const transaction = await verifyPaystackTransaction(reference);
        if (!transaction || transaction.status !== "success" ||
            Number(transaction.amount) !== MONTHLY_PRICE * 100 ||
            String(transaction.currency).toUpperCase() !== "NGN" ||
            String(transaction.reference) !== reference) {
            payment.status = "failed";
            await payment.save();
            return res.status(400).json({ success: false, message: "Paystack could not confirm the exact ₦2,500 subscription payment." });
        }
        const user = await User.findById(req.user._id);
        const application = await Application.findOne({ userId: req.user._id });
        if (!user || !application || application.status !== "approved" || user.verifiedBadgeStatus !== "approved") {
            return res.status(403).json({ success: false, message: "Identity verification is not approved. Contact 2Chat support." });
        }
        // Claim this payment atomically. Concurrent verification requests must
        // never extend the same 30-day subscription more than once.
        const claimedPayment = await Payment.findOneAndUpdate(
            { _id: payment._id, status: "pending" },
            { $set: { status: "processing" } },
            { new: true }
        );
        if (!claimedPayment) {
            const latestPayment = await Payment.findById(payment._id).lean();
            if (latestPayment?.status === "paid") {
                return res.json({ success: true, message: "Payment already verified.", expiresAt: latestPayment.periodEndsAt });
            }
            return res.status(409).json({ success: false, message: "This payment is already being processed. Please check again shortly." });
        }

        const now = new Date();
        const startsAt = user.verifiedBadgeExpiresAt && user.verifiedBadgeExpiresAt > now ? user.verifiedBadgeExpiresAt : now;
        const endsAt = new Date(startsAt.getTime() + 30 * 24 * 60 * 60 * 1000);

        try {
            user.verifiedBadgeExpiresAt = endsAt;
            await user.save();

            claimedPayment.status = "paid";
            claimedPayment.transactionId = String(transaction.id || "");
            claimedPayment.paidAt = transaction.paid_at ? new Date(transaction.paid_at) : now;
            claimedPayment.periodStartsAt = startsAt;
            claimedPayment.periodEndsAt = endsAt;
            await claimedPayment.save();
        } catch (activationError) {
            // Release the claim only if it is still processing. If the user
            // update succeeded but payment persistence failed, support must
            // reconcile this payment before another verification attempt.
            await Payment.updateOne(
                { _id: claimedPayment._id, status: "processing" },
                { $set: { status: "failed" } }
            );
            throw activationError;
        }

        return res.json({ success: true, message: "Paystack payment verified and verified badge subscription activated.", expiresAt: endsAt });
    } catch (error) {
        console.error("VERIFIED BADGE PAYMENT VERIFY ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not verify Paystack payment." });
    }
};

exports.listApplications = async (req, res) => {
    try {
        if (req.user.role !== "admin") return res.status(403).json({ success: false, message: "Admin access required." });
        const applications = await Application.find({ status: "pending" })
            .populate("userId", "username email createdAt avatar")
            .sort({ createdAt: 1 }).limit(100).lean();
        return res.json({ success: true, applications });
    } catch (error) {
        console.error("VERIFIED BADGE ADMIN LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load applications." });
    }
};

exports.reviewApplication = async (req, res) => {
    try {
        if (req.user.role !== "admin") return res.status(403).json({ success: false, message: "Admin access required." });
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid application ID." });
        const status = String(req.body.status || "");
        if (!["approved", "rejected"].includes(status)) return res.status(400).json({ success: false, message: "Status must be approved or rejected." });
        const reviewNote = String(req.body.reviewNote || "").trim().slice(0, 500);
        const application = await Application.findById(req.params.id);
        if (!application) return res.status(404).json({ success: false, message: "Application not found." });
        application.status = status;
        application.reviewedBy = req.user._id;
        application.reviewedAt = new Date();
        application.reviewNote = reviewNote;
        await application.save();
        const user = await User.findById(application.userId);
        if (user) {
            user.verifiedBadgeStatus = status;
            if (status === "rejected") user.verifiedBadgeExpiresAt = null;
            await user.save();
        }
        await writeAdminAuditLog(req, {
            action: "verified_badge_" + status,
            targetType: "user",
            targetId: application.userId,
            summary: "Admin " + status + " a personal verification application",
            reason: reviewNote,
            metadata: { applicationId: String(application._id) }
        });
        return res.json({ success: true, message: "Verification application " + status + ".", application: { id: application._id, status, reviewNote } });
    } catch (error) {
        console.error("VERIFIED BADGE ADMIN REVIEW ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not review application." });
    }
};
