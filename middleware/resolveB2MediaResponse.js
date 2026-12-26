const { resolveB2MediaDeep } = require("../config/backblaze");

// Database stores private B2 object keys as b2://... markers. Resolve them
// only at the API boundary so clients receive short-lived signed URLs while
// the database retains durable object keys.
module.exports = function resolveB2MediaResponse(req, res, next) {
    const originalJson = res.json.bind(res);
    res.json = function jsonWithB2Media(body) {
        try {
            return originalJson(resolveB2MediaDeep(body));
        } catch (error) {
            console.error("B2 MEDIA RESPONSE SIGNING ERROR:", error);
            return originalJson({
                success: false,
                message: "Media delivery is temporarily unavailable."
            });
        }
    };
    next();
};
