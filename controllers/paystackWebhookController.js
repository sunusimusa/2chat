const crypto =
    require("crypto");

const CoinPurchase =
    require("../models/CoinPurchase");
const ExpertBooking = require("../models/ExpertBooking");

const {
    verifyPaystackTransaction
} =
    require("../services/paystackService");

const {
    creditCoinPurchase
} =
    require("../services/coinPurchaseCreditService");


// =====================================================
// VERIFY PAYSTACK WEBHOOK SIGNATURE
// =====================================================

function verifyWebhookSignature(
    req
) {

    const secretKey =
        process.env.PAYSTACK_SECRET_KEY;


    if (!secretKey) {

        throw new Error(
            "PAYSTACK_SECRET_KEY is missing."
        );

    }


    const signature =
        req.headers[
            "x-paystack-signature"
        ];


    if (!signature) {

        return false;

    }


    const rawBody =
        req.rawBody;


    if (!rawBody) {

        return false;

    }


    const expected =
        crypto
            .createHmac(
                "sha512",
                secretKey
            )
            .update(
                rawBody
            )
            .digest(
                "hex"
            );


    const actualBuffer =
        Buffer.from(
            signature,
            "utf8"
        );

    const expectedBuffer =
        Buffer.from(
            expected,
            "utf8"
        );


    if (
        actualBuffer.length !==
        expectedBuffer.length
    ) {

        return false;

    }


    return crypto.timingSafeEqual(
        actualBuffer,
        expectedBuffer
    );

}


// =====================================================
// PAYSTACK WEBHOOK
// =====================================================

exports.paystackWebhook =
async (
    req,
    res
) => {

    try {

        // =========================================
        // VERIFY SIGNATURE
        // =========================================

        const valid =
            verifyWebhookSignature(
                req
            );


        if (!valid) {

            console.warn(
                "⚠️ Invalid Paystack webhook signature."
            );


            return res
                .status(401)
                .json({

                    success:
                        false,

                    message:
                        "Invalid webhook signature."

                });

        }


        // =========================================
        // PAYLOAD
        // =========================================

        const payload =
            req.body;


        const eventType =
            payload?.event;


        const payment =
            payload?.data;


        console.log(
            "📩 PAYSTACK WEBHOOK:",
            eventType
        );


        // =========================================
        // EXPERT BOOKING REFUND STATUS EVENTS
        // =========================================
        if (["refund.pending", "refund.processing", "refund.processed", "refund.failed", "refund.needs-attention"].includes(eventType)) {
            const transactionReference = payment?.transaction_reference;
            if (!transactionReference) return res.status(200).json({ success: true, message: "Refund event has no transaction reference." });
            const booking = await ExpertBooking.findOne({ "payment.reference": transactionReference });
            if (!booking) return res.status(200).json({ success: true, message: "No matching Expert booking refund." });
            const refundStatus = String(payment.status || eventType.replace("refund.", "")).toLowerCase();
            const eventAmount = Number(payment.amount);
            if (payment.currency && String(payment.currency).toUpperCase() !== booking.currency) {
                return res.status(400).json({ success: false, message: "Refund currency mismatch." });
            }
            if (Number.isFinite(eventAmount) && eventAmount !== Math.round(booking.amount * 100)) {
                return res.status(400).json({ success: false, message: "Refund amount mismatch." });
            }
            if (eventType === "refund.processed") {
                booking.status = "refunded";
                booking.payment.refundedAt = new Date();
            } else if (eventType === "refund.failed") {
                booking.status = "refund_requested";
            } else {
                booking.status = "refund_processing";
            }
            booking.payment.refundStatus = refundStatus;
            if (payment.refund_reference) booking.payment.refundReference = String(payment.refund_reference);
            await booking.save();
            return res.status(200).json({ success: true, message: "Expert booking refund status updated." });
        }

        // =========================================
        // ONLY PROCESS CHARGE.SUCCESS
        // =========================================

        if (
            eventType !==
            "charge.success"
        ) {

            return res
                .status(200)
                .json({

                    success:
                        true,

                    message:
                        "Webhook received."

                });

        }


        if (!payment) {

            return res
                .status(200)
                .json({

                    success:
                        true,

                    message:
                        "Webhook data missing."

                });

        }


        // =========================================
        // PAYMENT REFERENCE
        // =========================================

        const reference =
            payment.reference;


        if (!reference) {

            return res
                .status(200)
                .json({

                    success:
                        true,

                    message:
                        "Payment reference missing."

                });

        }


        // =========================================
        // FIND PURCHASE
        // =========================================

        const purchase =
            await CoinPurchase.findOne({
                reference
            });


        if (!purchase) {
            // Expert bookings share the Paystack webhook endpoint, but have a
            // separate immutable booking record and never credit the coin wallet.
            const booking = await ExpertBooking.findOne({ "payment.reference": reference });
            if (!booking) {
                return res.status(200).json({ success: true, message: "No matching payment order." });
            }
            if (booking.status === "confirmed" && booking.payment?.verifiedAt) {
                return res.status(200).json({ success: true, message: "Booking payment already processed." });
            }
            if (booking.status !== "payment_pending") {
                return res.status(200).json({ success: true, message: "Booking is not awaiting payment." });
            }
            const verified = await verifyPaystackTransaction(reference);
            const expectedAmount = Math.round(Number(booking.amount) * 100);
            if (!verified || verified.status !== "success" ||
                Number(verified.amount) !== expectedAmount ||
                String(verified.currency || "").toUpperCase() !== booking.currency ||
                String(verified.reference || "") !== reference) {
                return res.status(400).json({ success: false, message: "Booking payment verification failed." });
            }
            const updated = await ExpertBooking.findOneAndUpdate(
                { _id: booking._id, status: "payment_pending", "payment.verifiedAt": null },
                { $set: {
                    status: "confirmed",
                    "payment.transactionId": String(verified.id || ""),
                    "payment.paidAt": verified.paid_at ? new Date(verified.paid_at) : new Date(),
                    "payment.verifiedAt": new Date()
                } },
                { new: true }
            );
            return res.status(200).json({
                success: true,
                message: updated ? "Expert booking payment verified." : "Booking payment was already processed."
            });
        }


        // =========================================
        // ALREADY CREDITED
        // =========================================

        if (
            purchase.coinsCredited ===
            true
        ) {

            console.log(
                "ℹ️ Payment already processed:",
                reference
            );


            return res
                .status(200)
                .json({

                    success:
                        true,

                    message:
                        "Payment already processed."

                });

        }


        // =========================================
        // VERIFY PAYMENT DIRECTLY WITH PAYSTACK
        // =========================================

        const verifiedPayment =
            await verifyPaystackTransaction(
                reference
            );


        // =========================================
        // VERIFY SUCCESS STATUS
        // =========================================

        if (
            !verifiedPayment ||
            verifiedPayment.status !==
            "success"
        ) {

            console.warn(
                "⚠️ Paystack transaction not successful:",
                reference
            );


            return res
                .status(200)
                .json({

                    success:
                        true,

                    message:
                        "Payment not successful."

                });

        }


        // =========================================
        // VERIFY AMOUNT
        // =========================================
        //
        // CoinPurchase amount = NGN
        // Paystack amount = kobo
        //
        // Example:
        //
        // ₦100 = 10000 kobo
        //
        // =========================================

        const expectedAmount =
            Math.round(
                Number(
                    purchase.amount
                ) * 100
            );


        const paidAmount =
            Number(
                verifiedPayment.amount
            );


        if (
            paidAmount !==
            expectedAmount
        ) {

            console.error(
                "❌ Paystack amount mismatch:",
                {
                    reference,
                    expectedAmount,
                    paidAmount
                }
            );


            return res
                .status(400)
                .json({

                    success:
                        false,

                    message:
                        "Payment amount mismatch."

                });

        }


        // =========================================
        // VERIFY CURRENCY
        // =========================================

        const expectedCurrency =
            String(
                purchase.currency ||
                "NGN"
            )
                .trim()
                .toUpperCase();


        const paidCurrency =
            String(
                verifiedPayment.currency ||
                ""
            )
                .trim()
                .toUpperCase();


        if (
            paidCurrency !==
            expectedCurrency
        ) {

            console.error(
                "❌ Paystack currency mismatch:",
                {
                    reference,
                    expectedCurrency,
                    paidCurrency
                }
            );


            return res
                .status(400)
                .json({

                    success:
                        false,

                    message:
                        "Payment currency mismatch."

                });

        }


        // =========================================
        // CREDIT COINS
        // =========================================

        await creditCoinPurchase(
            purchase._id,
            verifiedPayment
        );


        // =========================================
        // SUCCESS
        // =========================================

        console.log(
            "✅ PAYSTACK COINS CREDITED:",
            purchase.reference,
            purchase.coins
        );


        return res
            .status(200)
            .json({

                success:
                    true,

                message:
                    "Payment verified and coins credited."

            });


    } catch (err) {

        console.error(
            "❌ PAYSTACK WEBHOOK ERROR:",
            err
        );


        return res
            .status(500)
            .json({

                success:
                    false,

                message:
                    "Webhook processing failed."

            });

    }

};
