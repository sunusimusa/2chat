const crypto = require("crypto");

function normalizePhone(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const digits = raw.replace(/\\D/g, "");
    if (digits.length < 7 || digits.length > 15) return "";

    // Normalize common Nigerian local format to E.164 (+234).
    if (digits.length === 11 && digits.startsWith("0")) return "+234" + digits.slice(1);
    if (digits.length === 13 && digits.startsWith("234")) return "+" + digits;
    if (raw.startsWith("+")) return "+" + digits;

    // Keep international numbers without a plus in canonical international form.
    return "+" + digits;
}

function hashPhone(value) {
    const normalized = normalizePhone(value);
    return normalized ? crypto.createHash("sha256").update(normalized).digest("hex") : "";
}

module.exports = { normalizePhone, hashPhone };
