const crypto = require("node:crypto");

const LOCK_ID = "cloudinary-to-b2";
const DEFAULT_LEASE_MS = 12 * 60 * 1000;

/**
 * Acquire the single migration-wide lease. The singleton row is initialized
 * separately so competing first-time callers cannot both win an upsert.
 */
async function acquireMigrationLock(Lock, options = {}) {
    if (!Lock) throw new Error("Migration lock model is required.");
    const now = options.now instanceof Date ? options.now : new Date();
    const leaseMs = Number.isSafeInteger(options.leaseMs) && options.leaseMs > 0
        ? Math.min(options.leaseMs, DEFAULT_LEASE_MS) : DEFAULT_LEASE_MS;
    const ownerToken = options.ownerToken || crypto.randomUUID();

    try {
        await Lock.updateOne(
            { _id: LOCK_ID },
            { $setOnInsert: { ownerToken: null, leaseExpiresAt: null } },
            { upsert: true }
        );
    } catch (error) {
        if (!error || error.code !== 11000) throw error;
    }

    const lock = await Lock.findOneAndUpdate({
        _id: LOCK_ID,
        $or: [
            { leaseExpiresAt: null },
            { leaseExpiresAt: { $lte: now } },
            { ownerToken }
        ]
    }, {
        $set: {
            ownerToken,
            leaseExpiresAt: new Date(now.getTime() + leaseMs)
        }
    }, { new: true });
    return lock ? { ownerToken, leaseExpiresAt: lock.leaseExpiresAt } : null;
}

async function releaseMigrationLock(Lock, ownerToken) {
    if (!Lock || typeof ownerToken !== "string" || !ownerToken) return false;
    const result = await Lock.updateOne(
        { _id: LOCK_ID, ownerToken },
        { $set: { ownerToken: null, leaseExpiresAt: null } }
    );
    return result.modifiedCount === 1;
}

async function withMigrationLock(Lock, operation, options = {}) {
    if (typeof operation !== "function") throw new Error("A migration operation is required.");
    const lease = await acquireMigrationLock(Lock, options);
    if (!lease) return { status: "locked" };
    try {
        return await operation();
    } finally {
        await releaseMigrationLock(Lock, lease.ownerToken).catch(() => false);
    }
}

module.exports = {
    LOCK_ID,
    DEFAULT_LEASE_MS,
    acquireMigrationLock,
    releaseMigrationLock,
    withMigrationLock
};
