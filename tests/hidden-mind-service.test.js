"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createChallenge, publicChallenge } = require("../services/hiddenMindService");

test("creates twelve vault challenges with increasing rotation complexity", () => {
  const first = createChallenge(1);
  const last = createChallenge(12);
  assert.equal(first.box, 1);
  assert.equal(first.rotationSequence.length, 3);
  assert.equal(last.box, 12);
  assert.equal(last.rotationSequence.length, 6);
  assert.ok(last.answer > 0);
});

test("public challenge exposes face clues but never the answer or full expected sequence", () => {
  const challenge = createChallenge(8);
  const safe = publicChallenge(challenge);
  assert.equal(safe.expression, challenge.expression);
  assert.equal(safe.clues.length, challenge.rotationSequence.length);
  assert.equal(Object.hasOwn(safe, "answer"), false);
  assert.equal(Object.hasOwn(safe, "rotationSequence"), false);
  assert.ok(safe.clues.every(clue => ["up","down","left","right"].includes(clue.direction)));
});

test("all rotation clues are attached to real vault faces", () => {
  for (let box = 1; box <= 12; box++) {
    const challenge = createChallenge(box);
    assert.ok(challenge.clues.every(clue => ["front","right","back","left","top","bottom"].includes(clue.side)));
  }
});
