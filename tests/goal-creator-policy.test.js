const test = require("node:test");
const assert = require("node:assert/strict");
const { buildGoalCreatorFilter, isFollowingCreator } = require("../utils/goalCreatorPolicy");

test("creator query excludes self, users blocked by me, and users who blocked me", () => {
  const filter = buildGoalCreatorFilter(["u1", "u2", "u3"], {
    _id: "self",
    blockedUsers: ["u2"],
    following: []
  });
  assert.deepEqual(filter._id, { $in: ["u1", "u2", "u3"], $nin: ["u2"], $ne: "self" });
  assert.deepEqual(filter.blockedUsers, { $ne: "self" });
  assert.deepEqual(filter.isSuspended, { $ne: true });
  assert.equal(filter.deletionScheduledFor, null);
});

test("following check is case-insensitive", () => {
  assert.equal(isFollowingCreator("CreatorName", ["creatorname"]), true);
  assert.equal(isFollowingCreator("other", ["creatorname"]), false);
});
