const test = require("node:test");
const assert = require("node:assert/strict");
const { isSafePublicGoalGroup } = require("../utils/goalGroupPolicy");

test("only recommends public groups", () => {
  assert.equal(isSafePublicGoalGroup({ privacy: "private", owner: "host", members: [] }, new Set(), new Set(), new Set()), false);
});

test("excludes a public group owned by someone who blocked the requester", () => {
  assert.equal(isSafePublicGoalGroup({ privacy: "public", owner: "blockedhost", members: [] }, new Set(), new Set(["blockedhost"]), new Set()), false);
});

test("excludes a public group containing a user blocked by the requester", () => {
  assert.equal(isSafePublicGoalGroup({ privacy: "public", owner: "host", members: ["blockeduser"] }, new Set(["blockeduser"]), new Set(), new Set()), false);
});

test("allows a safe public group", () => {
  assert.equal(isSafePublicGoalGroup({ privacy: "public", owner: "host", members: ["member"] }, new Set(), new Set(), new Set()), true);
});
