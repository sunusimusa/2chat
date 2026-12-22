const test = require("node:test");
const assert = require("node:assert/strict");
const { isGroupMember } = require("../utils/groupMembership");

test("allows a listed group member", () => {
  assert.equal(isGroupMember({ members: ["alice", "bob"] }, "bob"), true);
});

test("allows the group owner even if the members array is missing", () => {
  assert.equal(isGroupMember({ owner: "owner" }, "owner"), true);
});

test("rejects a user who is not a member or owner", () => {
  assert.equal(isGroupMember({ owner: "owner", members: ["alice"] }, "mallory"), false);
});

test("fails closed for missing group, missing username, or malformed members", () => {
  assert.equal(isGroupMember(null, "alice"), false);
  assert.equal(isGroupMember({ members: ["alice"] }, ""), false);
  assert.equal(isGroupMember({ members: null, owner: "owner" }, "stranger"), false);
});
