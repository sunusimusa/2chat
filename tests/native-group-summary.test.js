const test = require("node:test");
const assert = require("node:assert/strict");
const { toNativeGroupSummary } = require("../utils/nativeGroupSummary");

test("native group summary exposes only approved fields and computes member count", () => {
  const result = toNativeGroupSummary({
    _id: "group-1", name: "Study Circle", avatar: "/avatar.png",
    description: "Learning together", owner: "owner1", privacy: "private",
    members: ["owner1", "member1"], admins: ["owner1"],
    inviteCode: "secret-invite", memberCount: 999, lastMessage: "Hello",
    lastMessageSender: "member1", lastMessageTime: "2026-12-20T10:00:00.000Z",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z", internalFlag: true
  });
  assert.deepEqual(Object.keys(result), [
    "_id", "name", "avatar", "description", "owner", "privacy",
    "memberCount", "lastMessage", "lastMessageSender",
    "lastMessageTime", "createdAt", "updatedAt"
  ]);
  assert.equal(result.memberCount, 2);
  assert.equal("members" in result, false);
  assert.equal("admins" in result, false);
  assert.equal("inviteCode" in result, false);
  assert.equal("internalFlag" in result, false);
});

test("native group summary handles missing member arrays and group values", () => {
  const result = toNativeGroupSummary({ _id: "group-2", name: "Empty" });
  assert.equal(result.memberCount, 0);
  assert.equal(result.privacy, "public");
  assert.equal(toNativeGroupSummary(null), null);
});
