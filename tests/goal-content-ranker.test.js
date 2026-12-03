const test = require("node:test");
const assert = require("node:assert/strict");
const { scoreGoalContent, rankGoalContent } = require("../utils/goalContentRanker");

test("scores matching goal terms and category", () => {
  const result = scoreGoalContent({ text: "Business marketing tips", category: "grow_business" }, ["business", "marketing"], "grow_business");
  assert.ok(result.score >= 7);
  assert.deepEqual(result.matchedTerms, ["business", "marketing"]);
});

test("ranks more relevant content ahead of newer weak matches", () => {
  const ranked = rankGoalContent([
    { id: "new", text: "A general update", createdAt: "2026-12-02T12:00:00Z" },
    { id: "relevant", text: "Business marketing and customers", createdAt: "2026-11-30T12:00:00Z" }
  ], ["business", "marketing", "customers"], "grow_business");
  assert.equal(ranked[0].id, "relevant");
});

test("uses recency as a tie-breaker", () => {
  const ranked = rankGoalContent([
    { id: "old", text: "learn coding", createdAt: "2026-01-01T00:00:00Z" },
    { id: "new", text: "learn coding", createdAt: "2026-02-01T00:00:00Z" }
  ], ["learn", "coding"], "learn_skill");
  assert.equal(ranked[0].id, "new");
});
