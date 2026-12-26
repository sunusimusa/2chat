const LEASE_MS = 2 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function assertIdentity(identity) {
    if (!identity || !identity.model || !identity.documentId || !identity.field ||
        !/^[a-f0-9]{64}$/.test(identity.sourceHash) ||
        !Number.isInteger(identity.arrayIndex) || identity.arrayIndex < -1) {
        throw new Error("Invalid Cloudinary migration identity.");
    }
}

function identityFilter(identity) {
    assertIdentity(identity);
    return {
        model: identity.model,
        documentId: identity.documentId,
        field: identity.field,
        arrayIndex: identity.arrayIndex,
        sourceHash: identity.sourceHash
    };
}

async function claimMigration(Ledger, identity, now = new Date()) {
    const filter = identityFilter(identity);
    try {
        await Ledger.updateOne(filter, {
            $setOnInsert: { ...filter, status: "pending", stage: "pending", attempts: 0 }
        }, { upsert: true, setDefaultsOnInsert: true });
    } catch (error) {
        // Two workers can race to create the same unique migration identity.
        // The winner's ledger row is authoritative; continue to the atomic claim.
        if (!error || error.code !== 11000) throw error;
    }

    return Ledger.findOneAndUpdate({
        ...filter,
        attempts: { $lt: MAX_ATTEMPTS },
        $or: [
            { status: { $in: ["pending", "failed"] } },
            { status: "processing", leaseExpiresAt: { $lte: now } }
        ]
    }, {
        $set: {
            status: "processing",
            leaseExpiresAt: new Date(now.getTime() + LEASE_MS),
            lastErrorCode: ""
        },
        $inc: { attempts: 1 }
    }, { new: true, runValidators: true });
}

async function transition(Ledger, identity, from, values) {
    const filter = identityFilter(identity);
    const result = await Ledger.updateOne({
        ...filter,
        status: from
    }, {
        $set: values,
        $unset: { leaseExpiresAt: 1 }
    }, { runValidators: true });
    return result.modifiedCount === 1;
}

async function markUploaded(Ledger, identity, upload) {
    if (!upload || typeof upload.b2Key !== "string" ||
        !/^b2:\/\/[A-Za-z0-9._!\-/]+$/.test(upload.b2Key) ||
        !Number.isSafeInteger(upload.bytes) || upload.bytes <= 0 ||
        !/^[a-f0-9]{64}$/.test(upload.sha256) ||
        typeof upload.contentType !== "string" || !upload.contentType) {
        throw new Error("Invalid B2 upload receipt.");
    }
    const result = await Ledger.updateOne({
        ...identityFilter(identity),
        status: "processing"
    }, {
        $set: {
            stage: "uploaded",
            b2Key: upload.b2Key,
            bytes: upload.bytes,
            sha256: upload.sha256,
            contentType: upload.contentType
        }
    }, { runValidators: true });
    return result.modifiedCount === 1;
}

async function markVerified(Ledger, identity, verification) {
    if (!verification || verification.exists !== true ||
        !Number.isSafeInteger(verification.bytes) || verification.bytes <= 0 ||
        !/^[a-f0-9]{64}$/.test(verification.sha256)) {
        throw new Error("B2 object verification did not pass.");
    }
    const result = await Ledger.updateOne({
        ...identityFilter(identity),
        status: "processing",
        stage: "uploaded",
        bytes: verification.bytes,
        sha256: verification.sha256,
        contentType: String(verification.contentType || "").toLowerCase()
    }, {
        $set: { stage: "verified" }
    }, { runValidators: true });

    if (result.modifiedCount !== 1) {
        throw new Error("B2 object verification did not pass: receipt does not match the uploaded ledger record.");
    }
    return true;
}

async function markUpdated(Ledger, identity) {
    return transition(Ledger, identity, "processing", {
        status: "updated",
        stage: "updated",
        completedAt: new Date()
    });
}

async function markStale(Ledger, identity) {
    return transition(Ledger, identity, "processing", {
        status: "stale",
        lastErrorCode: "SOURCE_CHANGED"
    });
}

async function markFailed(Ledger, identity, errorCode) {
    return transition(Ledger, identity, "processing", {
        status: "failed",
        lastErrorCode: String(errorCode || "MIGRATION_FAILED").slice(0, 80)
    });
}

module.exports = {
    LEASE_MS,
    MAX_ATTEMPTS,
    claimMigration,
    markUploaded,
    markVerified,
    markUpdated,
    markStale,
    markFailed
};
