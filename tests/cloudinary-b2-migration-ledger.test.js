const test = require("node:test");
const assert = require("node:assert/strict");
const {
    LEASE_MS,
    MAX_ATTEMPTS,
    claimMigration,
    markUploaded,
    markVerified,
    markUpdated,
    markFailed
} = require("../services/cloudinaryB2MigrationLedger");

const identity = {
    model: "Post",
    documentId: "0123456789abcdef01234567",
    field: "image",
    arrayIndex: -1,
    sourceHash: "a".repeat(64)
};

function mockLedger() {
    const calls = [];
    return {
        calls,
        async updateOne(filter, update, options) {
            calls.push({ type: "updateOne", filter, update, options });
            if (filter.stage === "uploaded" &&
                (filter.bytes !== 10 || filter.sha256 !== "b".repeat(64) ||
                 filter.contentType !== "image/jpeg")) {
                return { modifiedCount: 0 };
            }
            return { modifiedCount: 1 };
        },
        findOneAndUpdate(filter, update, options) {
            calls.push({ type: "findOneAndUpdate", filter, update, options });
            return Promise.resolve({ status: "processing" });
        }
    };
}

test("claims are atomic, leased and bounded by retry count", async () => {
    const ledger = mockLedger();
    const now = new Date("2026-12-26T12:00:00.000Z");
    const result = await claimMigration(ledger, identity, now);
    assert.equal(result.status, "processing");
    assert.equal(ledger.calls[0].options.upsert, true);
    const claim = ledger.calls[1];
    assert.equal(claim.filter.attempts.$lt, MAX_ATTEMPTS);
    assert.equal(claim.update.$set.status, "processing");
    assert.equal(claim.update.$set.leaseExpiresAt.getTime(), now.getTime() + LEASE_MS);
    assert.deepEqual(claim.filter.$or[0].status.$in, ["pending", "failed"]);
});

test("upload receipt must include a valid key, byte count and digest", async () => {
    const ledger = mockLedger();
    await assert.rejects(markUploaded(ledger, identity, { b2Key: "b2://x", bytes: 1 }), /Invalid B2 upload receipt/);
    const ok = await markUploaded(ledger, identity, {
        b2Key: "b2://legacy-migration/post/a.jpg",
        bytes: 10,
        sha256: "b".repeat(64),
        contentType: "image/jpeg"
    });
    assert.equal(ok, true);
    assert.equal(ledger.calls[0].filter.status, "processing");
    assert.equal(ledger.calls[0].update.$set.stage, "uploaded");
});

test("verification must match uploaded bytes, MIME type and SHA-256 before verified state", async () => {
    const ledger = mockLedger();
    await assert.rejects(markVerified(ledger, identity, {
        exists: true, bytes: 10, contentType: "image/jpeg", sha256: "c".repeat(64)
    }), /did not pass/);
    await assert.rejects(markVerified(ledger, identity, {
        exists: true, bytes: 11, contentType: "image/jpeg", sha256: "b".repeat(64)
    }), /did not pass/);
    await assert.rejects(markVerified(ledger, identity, {
        exists: true, bytes: 10, contentType: "image/png", sha256: "b".repeat(64)
    }), /did not pass/);
    const ok = await markVerified(ledger, identity, {
        exists: true, bytes: 10, contentType: "image/jpeg", sha256: "b".repeat(64)
    });
    assert.equal(ok, true);
    assert.equal(ledger.calls[3].filter.status, "processing");
    assert.equal(ledger.calls[3].filter.stage, "uploaded");
    assert.equal(ledger.calls[3].update.$set.stage, "verified");
});

test("only verified items can complete and failures are retryable", async () => {
    const ledger = mockLedger();
    assert.equal(await markUpdated(ledger, identity), true);
    assert.equal(ledger.calls[0].filter.status, "processing");
    assert.equal(await markFailed(ledger, identity, "NETWORK_ERROR"), true);
    assert.equal(ledger.calls[1].filter.status, "processing");
    assert.equal(ledger.calls[1].update.$set.status, "failed");
});

test("concurrent unique-index upsert race proceeds to the atomic claim", async () => {
    let claimCalled = false;
    const ledger = {
        async updateOne() {
            const error = new Error("duplicate key");
            error.code = 11000;
            throw error;
        },
        async findOneAndUpdate() {
            claimCalled = true;
            return { status: "processing", stage: "pending" };
        }
    };
    const result = await claimMigration(ledger, identity);
    assert.equal(claimCalled, true);
    assert.equal(result.status, "processing");
});
