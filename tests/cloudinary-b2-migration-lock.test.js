const test = require("node:test");
const assert = require("node:assert/strict");
const {
    acquireMigrationLock,
    releaseMigrationLock,
    withMigrationLock
} = require("../services/cloudinaryB2MigrationLock");

function makeLock() {
    const row = { _id: "cloudinary-to-b2", ownerToken: null, leaseExpiresAt: null };
    return {
        row,
        async updateOne(filter, update, options) {
            if (options && options.upsert && !row._id) Object.assign(row, update.$setOnInsert);
            if (filter.ownerToken !== undefined && row.ownerToken !== filter.ownerToken) return { modifiedCount: 0 };
            if (update.$set) Object.assign(row, update.$set);
            return { modifiedCount: 1 };
        },
        async findOneAndUpdate(filter, update) {
            const nowLimit = filter.$or.find(item => item.leaseExpiresAt)?.leaseExpiresAt?.$lte;
            const free = row.leaseExpiresAt === null || (nowLimit && row.leaseExpiresAt <= nowLimit);
            if (!free) return null;
            Object.assign(row, update.$set);
            return { ...row };
        }
    };
}

test("only one owner can acquire the global migration lock", async () => {
    const Lock = makeLock();
    const first = await acquireMigrationLock(Lock, { ownerToken: "worker-a" });
    const second = await acquireMigrationLock(Lock, { ownerToken: "worker-b" });
    assert.equal(first.ownerToken, "worker-a");
    assert.equal(second, null);
});

test("expired lock can be taken over and old owner cannot release it", async () => {
    const Lock = makeLock();
    await acquireMigrationLock(Lock, {
        ownerToken: "worker-a",
        now: new Date("2026-01-01T00:00:00Z"),
        leaseMs: 1000
    });
    const next = await acquireMigrationLock(Lock, {
        ownerToken: "worker-b",
        now: new Date("2026-01-01T00:00:02Z")
    });
    assert.equal(next.ownerToken, "worker-b");
    assert.equal(await releaseMigrationLock(Lock, "worker-a"), false);
    assert.equal(Lock.row.ownerToken, "worker-b");
});

test("release is owner-only and withMigrationLock always releases", async () => {
    const Lock = makeLock();
    let ran = false;
    const result = await withMigrationLock(Lock, async () => {
        ran = true;
        return { status: "previewed" };
    }, { ownerToken: "worker-a" });
    assert.equal(ran, true);
    assert.deepEqual(result, { status: "previewed" });
    assert.equal(Lock.row.ownerToken, null);
    assert.equal(await releaseMigrationLock(Lock, "wrong-owner"), false);
});

test("locked invocation does not run its operation", async () => {
    const Lock = makeLock();
    await acquireMigrationLock(Lock, { ownerToken: "worker-a" });
    let ran = false;
    const result = await withMigrationLock(Lock, async () => { ran = true; });
    assert.deepEqual(result, { status: "locked" });
    assert.equal(ran, false);
});


test("same owner token cannot acquire an already-held lease twice", async () => {
    const Lock = makeLock();
    const first = await acquireMigrationLock(Lock, { ownerToken: "shared-worker-token" });
    const second = await acquireMigrationLock(Lock, { ownerToken: "shared-worker-token" });
    assert.equal(first.ownerToken, "shared-worker-token");
    assert.equal(second, null);
    assert.equal(Lock.row.ownerToken, "shared-worker-token");
});
