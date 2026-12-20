const { buildPublicGroupFilter } = require("../utils/publicGroupFilter");
const test = require("node:test");
const assert = require("node:assert/strict");
const { toPublicGroupSummary } = require("../utils/publicGroupSummary");

test("public group summary returns only allowlisted fields", () => {
  const summary = toPublicGroupSummary({
    _id: "group-1",
    name: "Public group",
    description: "Description",
    avatar: "/avatar.png",
    cover: "/cover.png",
    privacy: "public",
    owner: "owner",
    members: ["owner", "member"],
    admins: ["owner"],
    inviteCode: "secret-invite",
    lastMessage: "private message",
    lastMessageSender: "member",
    memberCount: 2
  }, "member");

  assert.deepEqual(Object.keys(summary).sort(), [
    "_id", "avatar", "cover", "description", "isMember",
    "isOwner", "memberCount", "name", "privacy"
  ]);
  assert.equal(summary.isMember, true);
  assert.equal(summary.isOwner, false);
  assert.equal("members" in summary, false);
  assert.equal("admins" in summary, false);
  assert.equal("inviteCode" in summary, false);
  assert.equal("lastMessage" in summary, false);
});

test("owner is treated as a member even if legacy members array omits owner", () => {
  const summary = toPublicGroupSummary({
    _id: "group-2",
    owner: "owner",
    members: [],
    memberCount: 0
  }, "owner");

  assert.equal(summary.isMember, true);
  assert.equal(summary.isOwner, true);
});

test("missing group returns null and unauthenticated user is not a member", () => {
  assert.equal(toPublicGroupSummary(null), null);
  const summary = toPublicGroupSummary({ _id: "group-3", members: ["someone"] });
  assert.equal(summary.isMember, false);
  assert.equal(summary.isOwner, false);
});


test("public group discovery includes private groups only for their members and owners", () => {
  assert.deepEqual(buildPublicGroupFilter(), {
    privacy: { $ne: "private" }
  });
  assert.deepEqual(buildPublicGroupFilter("member1"), {
    $or: [
      { privacy: { $ne: "private" } },
      { members: "member1" },
      { owner: "member1" }
    ]
  });
});
