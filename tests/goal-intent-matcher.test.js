const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeIntentText,
  detectGoalLanguage,
  buildGoalSearchTerms
} = require("../utils/goalIntentMatcher");

test("normalizes Hausa text with accents and punctuation", () => {
  assert.equal(normalizeIntentText("Ina son koyon Turanci!"), "ina son koyon turanci");
});

test("detects a common Hausa goal phrase", () => {
  assert.equal(detectGoalLanguage("Ina son fara kasuwanci"), "ha");
});

test("expands a Hausa business goal into English and Hausa search terms", () => {
  const terms = buildGoalSearchTerms("Ina son fara kasuwanci", "learn_skill");
  assert.ok(terms.includes("kasuwanci"));
  assert.ok(terms.includes("business"));
  assert.ok(terms.includes("marketing"));
  assert.ok(!terms.includes("javascript"));
});

test("expands a Hausa English-learning goal into related terms", () => {
  const terms = buildGoalSearchTerms("Ina son koyon Turanci", "learn_skill");
  assert.ok(terms.includes("turanci"));
  assert.ok(terms.includes("english"));
  assert.ok(terms.includes("vocabulary"));
});

test("keeps English goal language and keywords", () => {
  assert.equal(detectGoalLanguage("Learn web development"), "en");
  const terms = buildGoalSearchTerms("Learn web development", "learn_skill");
  assert.ok(terms.includes("web"));
  assert.ok(terms.includes("programming"));
});


test("understands common Hausa business wording such as opening a shop", () => {
  const text = "Zan bude shago in fara sayar da kaya";
  assert.equal(detectGoalLanguage(text), "ha");
  const terms = buildGoalSearchTerms(text, "other");
  assert.ok(terms.includes("business"));
  assert.ok(terms.includes("marketing"));
  assert.ok(terms.includes("shago"));
});

test("understands Hausa job-seeking and fitness phrases", () => {
  assert.equal(detectGoalLanguage("Ina neman aiki"), "ha");
  assert.ok(buildGoalSearchTerms("Ina neman aiki", "career").includes("job"));
  assert.ok(buildGoalSearchTerms("Ina son rage nauyi", "fitness").includes("workout"));
});
