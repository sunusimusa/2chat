const test = require("node:test");
const assert = require("node:assert/strict");
const { normalize, overlapScore, scoreIntentMatch, rankIntentCandidates } = require("../utils/intentNetworkMatcher");

test("normalizes Hausa and English text", () => {
  assert.equal(normalize("Ina son koyon Turanci!"), "ina son koyon turanci");
});

test("scores a relevant offer against a stated need", () => {
  const result = scoreIntentMatch(
    { need: "I need help learning JavaScript programming", offer: "", category: "technology", languages: ["Hausa"] },
    { offer: "I teach JavaScript programming", need: "", category: "technology", languages: ["Hausa"] }
  );
  assert.ok(result.score >= 55);
  assert.ok(result.reasons.length >= 2);
});

test("returns zero when there is no meaningful overlap", () => {
  assert.equal(overlapScore("learn programming", "grow tomatoes"), 0);
});

test("filters self, blocked, paused, private and expired cards", () => {
  const viewer = { owner: "me", need: "learn coding", category: "technology" };
  const candidates = [
    { _id: "1", owner: "me", offer: "coding", category: "technology" },
    { _id: "2", owner: "blocked", offer: "coding", category: "technology" },
    { _id: "3", owner: "paused", status: "paused", offer: "coding", category: "technology" },
    { _id: "4", owner: "private", visibility: "followers", offer: "coding", category: "technology" },
    { _id: "5", owner: "expired", expiresAt: "2020-01-01", offer: "coding", category: "technology" },
    { _id: "6", owner: "good", offer: "coding", category: "technology" }
  ];
  const ranked = rankIntentCandidates(viewer, candidates, {
    viewerId: "me", blockedUserIds: ["blocked"], now: "2026-01-01"
  });
  assert.deepEqual(ranked.map(item => item.candidate._id), ["6"]);
});

test("ranks stronger offer-to-need matches first", () => {
  const viewer = { owner: "me", need: "learn JavaScript programming", category: "technology" };
  const ranked = rankIntentCandidates(viewer, [
    { _id: "weak", owner: "u1", offer: "business advice", category: "business" },
    { _id: "strong", owner: "u2", offer: "JavaScript programming mentor", category: "technology" }
  ], { viewerId: "me" });
  assert.equal(ranked[0].candidate._id, "strong");
});

test("allows follower-only cards only when the caller has pre-authorized them", () => {
  const viewer = { owner: "me", need: "learn coding", category: "technology" };
  const followerCard = { _id: "follower-card", owner: "friend", visibility: "followers", offer: "coding mentor", category: "technology" };
  assert.equal(rankIntentCandidates(viewer, [followerCard], { viewerId: "me" }).length, 0);
  assert.equal(rankIntentCandidates(viewer, [followerCard], {
    viewerId: "me", allowedVisibility: ["public", "followers"]
  }).length, 1);
});


test("matches curated Hausa and English equivalents without external AI", () => {
  assert.ok(overlapScore("Ina son koyon Turanci", "I can teach English") > 0);
  assert.ok(overlapScore("Ina neman mai taimaka min da shirye-shiryen kwamfuta", "I offer programming help") > 0);
  assert.ok(overlapScore("Ina neman tallace-tallace", "I offer marketing services") > 0);
});

test("does not create a match from unrelated generic Hausa and English words", () => {
  assert.equal(overlapScore("Ina neman aboki", "I grow tomatoes"), 0);
});

test("uses bilingual concept matching in the ranked results", () => {
  const viewer = { owner: "me", need: "Ina son koyon Turanci", category: "education" };
  const ranked = rankIntentCandidates(viewer, [
    { _id: "teacher", owner: "teacher", offer: "I teach English", category: "education" },
    { _id: "unrelated", owner: "other", offer: "I grow tomatoes", category: "agriculture" }
  ], { viewerId: "me" });
  assert.equal(ranked[0].candidate._id, "teacher");
  assert.equal(ranked.length, 1);
});


test("does not treat a computer as proof of programming intent", () => {
  assert.equal(overlapScore("Ina neman gyaran kwamfuta", "I offer programming lessons"), 0);
});


test("retains learning concepts in Hausa and English tokens", () => {
  assert.ok(overlapScore("Ina son koyon programming", "I teach coding") > 0);
  assert.ok(overlapScore("Ina son koyi coding", "I teach programming") > 0);
});


test("matches practical Hausa and English service phrases across distinct wording", () => {
  assert.ok(overlapScore("Ina bukatar gyaran bidiyo", "I provide video editing services") > 0);
  assert.ok(overlapScore("Ina neman wanda zai kula da shafukan sada zumunta", "I manage social media accounts") > 0);
  assert.ok(overlapScore("Ina neman gyaran kwamfuta", "I provide computer repair") > 0);
  assert.ok(overlapScore("Ina bukatar binciken bayanai", "I offer data analysis") > 0);
  assert.ok(overlapScore("Ina son koyon basirar wucin gadi", "I teach artificial intelligence") > 0);
});

test("does not confuse adjacent digital topics when their actual concepts differ", () => {
  assert.equal(overlapScore("Ina neman gyaran kwamfuta", "I teach programming lessons"), 0);
  assert.equal(overlapScore("Ina neman tallan kasuwanci", "I offer cybersecurity training"), 0);
});
