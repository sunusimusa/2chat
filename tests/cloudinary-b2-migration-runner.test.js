const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { migrateOneCloudinaryValue, deterministicB2Key } = require("../services/cloudinaryB2MigrationRunner");

const sourceUrl = "https://res.cloudinary.com/demo/image/upload/sample.jpg";
const documentId = "0123456789abcdef01234567";
const bytes = Buffer.from("2chat-legacy-image");
const digest = crypto.createHash("sha256").update(bytes).digest("hex");
const identity = {
    model: "Post",
    documentId,
    field: "image",
    arrayIndex: -1,
    sourceHash: crypto.createHash("sha256").update(sourceUrl).digest("hex")
};


function makeGlobalLock() {
    const row = { _id: "cloudinary-to-b2", ownerToken: null, leaseExpiresAt: null };
    return {
        row,
        async updateOne(filter, update) {
            if (filter.ownerToken !== undefined && row.ownerToken !== filter.ownerToken) return { modifiedCount: 0 };
            if (update.$set) Object.assign(row, update.$set);
            return { modifiedCount: 1 };
        },
        async findOneAndUpdate(filter, update) {
            const expiry = filter.$or.find(item => item.leaseExpiresAt)?.leaseExpiresAt?.$lte;
            const available = row.leaseExpiresAt === null ||
                (expiry && row.leaseExpiresAt <= expiry) ||
                row.ownerToken === update.$set.ownerToken;
            if (!available) return null;
            Object.assign(row, update.$set);
            return { ...row };
        }
    };
}

function makeLedger(stage = "pending") {
    const record = {
        ...identity,
        status: "pending",
        stage,
        attempts: 0,
        b2Key: stage === "pending" ? "" : "b2://legacy-migration/Post/test.jpg",
        bytes: stage === "pending" ? 0 : bytes.length,
        contentType: stage === "pending" ? "" : "image/jpeg",
        sha256: stage === "pending" ? "" : digest
    };
    return {
        record,
        async updateOne(filter, update, options) {
            if (options && options.upsert && record.status === "pending" && !record.sourceHash) {
                Object.assign(record, update.$setOnInsert);
                return { modifiedCount: 1 };
            }
            const matchesIdentity = filter.model === record.model &&
                filter.documentId === record.documentId &&
                filter.field === record.field &&
                filter.arrayIndex === record.arrayIndex &&
                filter.sourceHash === record.sourceHash;
            let matchesStatus = filter.status === record.status;
            if (filter.status && filter.status.$in) matchesStatus = filter.status.$in.includes(record.status);
            if (!matchesIdentity || !matchesStatus) return { modifiedCount: 0 };
            if (filter.bytes !== undefined && filter.bytes !== record.bytes) return { modifiedCount: 0 };
            if (filter.sha256 !== undefined && filter.sha256 !== record.sha256) return { modifiedCount: 0 };
            if (filter.contentType !== undefined && filter.contentType !== record.contentType) return { modifiedCount: 0 };
            Object.assign(record, update.$set || {});
            if (update.$unset) for (const key of Object.keys(update.$unset)) delete record[key];
            return { modifiedCount: 1 };
        },
        async findOneAndUpdate(filter, update) {
            const matchesIdentity = filter.model === record.model &&
                filter.documentId === record.documentId &&
                filter.field === record.field &&
                filter.arrayIndex === record.arrayIndex &&
                filter.sourceHash === record.sourceHash;
            const allowed = filter.$or.some(item =>
                item.status && item.status.$in && item.status.$in.includes(record.status)
            ) || (record.status === "processing" && record.leaseExpiresAt <= filter.$or[1].leaseExpiresAt.$lte);
            if (!matchesIdentity || !allowed || record.attempts >= filter.attempts.$lt) return null;
            Object.assign(record, update.$set);
            record.attempts += update.$inc.attempts;
            return { ...record };
        }
    };
}

test("deterministic key is stable and isolates model, record, field and source", () => {
    const first = deterministicB2Key(identity, "image/jpeg");
    const second = deterministicB2Key(identity, "image/jpeg");
    assert.equal(first, second);
    assert.match(first, /^2chat\\/legacy-migration\\/post\\/0123456789abcdef01234567\\/image-/);
    assert.match(first, /^2chat\\/legacy-migration\\/post\\/0123456789abcdef01234567\\/image-/);
});

test("migrates one item only after B2 HEAD verification and exact compare-and-set", async () => {
    const Ledger = makeLedger();
    const calls = [];
    const Model = {
        async updateOne(filter, update) {
            calls.push({ filter, update });
            return { modifiedCount: 1 };
        }
    };
    const result = await migrateOneCloudinaryValue({
        Model, Ledger, Lock: makeGlobalLock(), ...identity, sourceUrl,
        download: async url => {
            assert.equal(url, sourceUrl);
            return { filePath: "/tmp/test-media.bin", bytes: bytes.length, contentType: "image/jpeg", sha256: digest, cleanup: async () => {} };
        },
        upload: async (filePath, type, key, options) => {
            assert.equal(filePath, "/tmp/test-media.bin");
            assert.equal(options.sha256, digest);
            return "b2://" + key;
        },
        head: async key => ({
            bytes: bytes.length,
            contentType: "image/jpeg",
            sha256: digest
        })
    });
    assert.equal(result.status, "updated");
    assert.equal(Ledger.record.status, "updated");
    assert.equal(Ledger.record.stage, "updated");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].filter.image, sourceUrl);
    assert.match(calls[0].update.$set.image, /^b2:\/\//);
});

test("does not overwrite a newer media URL when compare-and-set no longer matches", async () => {
    const Ledger = makeLedger();
    const Model = { async updateOne() { return { modifiedCount: 0 }; } };
    const result = await migrateOneCloudinaryValue({
        Model, Ledger, Lock: makeGlobalLock(), ...identity, sourceUrl,
        download: async () => ({ filePath: "/tmp/test-media.bin", bytes: bytes.length, contentType: "image/jpeg", sha256: digest, cleanup: async () => {} }),
        upload: async (_filePath, _type, key) => "b2://" + key,
        head: async () => ({ bytes: bytes.length, contentType: "image/jpeg", sha256: digest })
    });
    assert.equal(result.status, "stale");
    assert.equal(Ledger.record.status, "stale");
});

test("resumes an expired uploaded checkpoint without downloading or uploading again", async () => {
    const Ledger = makeLedger("uploaded");
    Ledger.record.status = "processing";
    Ledger.record.leaseExpiresAt = new Date(Date.now() - 1000);
    const Model = { async updateOne() { return { modifiedCount: 1 }; } };
    let downloads = 0;
    let uploads = 0;
    const result = await migrateOneCloudinaryValue({
        Model, Ledger, Lock: makeGlobalLock(), ...identity, sourceUrl,
        download: async () => { downloads++; throw new Error("must not download"); },
        upload: async () => { uploads++; throw new Error("must not upload"); },
        head: async () => ({ bytes: bytes.length, contentType: "image/jpeg", sha256: digest })
    });
    assert.equal(result.status, "updated");
    assert.equal(downloads, 0);
    assert.equal(uploads, 0);
});


test("cleans temporary media when B2 upload fails", async () => {
    const Ledger = makeLedger();
    let cleaned = false;
    await assert.rejects(
        migrateOneCloudinaryValue({
            Model: { async updateOne() { return { modifiedCount: 1 }; } },
            Ledger,
            Lock: makeGlobalLock(),
            ...identity,
            sourceUrl,
            download: async () => ({
                filePath: "/tmp/test-media.bin",
                bytes: bytes.length,
                contentType: "image/jpeg",
                sha256: digest,
                cleanup: async () => { cleaned = true; }
            }),
            upload: async () => { throw new Error("simulated B2 upload failure"); },
            head: async () => { throw new Error("must not verify failed upload"); }
        }),
        /simulated B2 upload failure/
    );
    assert.equal(cleaned, true);
    assert.equal(Ledger.record.status, "failed");
});

test("busy global lock prevents all migration media operations", async () => {
    const Lock = makeGlobalLock();
    Lock.row.ownerToken = "another-worker";
    Lock.row.leaseExpiresAt = new Date(Date.now() + 60_000);
    let downloads = 0;
    const result = await migrateOneCloudinaryValue({
        Model: { async updateOne() { throw new Error("must not update"); } },
        Ledger: makeLedger(),
        Lock,
        ...identity,
        sourceUrl,
        download: async () => { downloads++; throw new Error("must not download"); }
    });
    assert.deepEqual(result, { status: "locked" });
    assert.equal(downloads, 0);
});


test("deterministic legacy migration keys remain inside the account-deletion 2chat namespace", () => {
    const key = deterministicB2Key(identity, "image/jpeg");
    assert.ok(key.startsWith("2chat/"));
    assert.equal(key.split("/").some(part => !part || part === "." || part === ".."), false);
});


test("migration ledger schema accepts every allowlisted media model", () => {
    const Ledger = require("../models/CloudinaryB2Migration");
    const allowed = Ledger.schema.path("model").enumValues;
    for (const model of ["User", "Post", "Message", "Group", "GroupMessage", "Page", "PagePost", "Status", "ShortVideo"]) {
        assert.ok(allowed.includes(model), `ledger schema must allow ${model}`);
    }
});
