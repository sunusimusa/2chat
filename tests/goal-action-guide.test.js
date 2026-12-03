const test = require("node:test");
const assert = require("node:assert/strict");
const { getGoalActionGuide } = require("../utils/goalActionGuide");

test("returns Hausa practical actions for business goals", () => {
  const guide = getGoalActionGuide("grow_business", "ha");
  assert.equal(guide.language, "ha");
  assert.ok(guide.actions.length >= 3);
  assert.ok(guide.actions.some(action => action.includes("customers") || action.includes("sayarwa") || action.includes("kasuwanci")));
});

test("returns English practical actions for skill goals", () => {
  const guide = getGoalActionGuide("learn_skill", "en");
  assert.equal(guide.language, "en");
  assert.ok(guide.actions.some(action => action.toLowerCase().includes("practice")));
});

test("falls back safely for unknown categories", () => {
  const guide = getGoalActionGuide("unknown_category", "ha");
  assert.equal(guide.language, "ha");
  assert.ok(guide.actions.length > 0);
});
