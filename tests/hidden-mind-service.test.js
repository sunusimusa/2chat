"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { MAX_VAULTS, createChallenge, publicChallenge } = require("../services/hiddenMindService");
const HiddenMindSession = require("../models/HiddenMindSession");

test("session schema accepts the completed state after Vault 30", () => {
  const currentBox = HiddenMindSession.schema.path("currentBox");
  assert.equal(currentBox.options.max, MAX_VAULTS + 1);
});

test("creates thirty vault challenges with increasing rotation complexity", () => {
  const first = createChallenge(1);
  const last = createChallenge(MAX_VAULTS);
  assert.equal(first.box, 1);
  assert.equal(first.rotationSequence.length, 3);
  assert.equal(last.box, 30);
  assert.equal(last.rotationSequence.length, 12);
  for (let box = 1; box <= MAX_VAULTS; box++) {
    assert.equal(createChallenge(box).rotationSequence.length, Math.min(box + 2, 12));
    const challenge = createChallenge(box);
    assert.ok(Number.isSafeInteger(challenge.answer));
    assert.ok(challenge.expression.length > 0);
  }
  assert.ok(last.answer > 0);
});

test("public challenge exposes face clues but never the answer or full expected sequence", () => {
  const challenge = createChallenge(8);
  const safe = publicChallenge(challenge);
  assert.equal(safe.expression, challenge.expression);
  assert.equal(safe.clues.length, 6);
  const faceOrder = ["front", "right", "back", "left", "top", "bottom"];
  const start = challenge.answer % faceOrder.length;
  const reconstructed = Array.from(
    { length: challenge.rotationSequence.length },
    (_, offset) => safe.clues.find(clue => clue.side === faceOrder[(start + offset) % faceOrder.length]).direction
  );
  assert.deepEqual(reconstructed, challenge.rotationSequence);
  assert.equal(Object.hasOwn(safe, "answer"), false);
  assert.equal(Object.hasOwn(safe, "rotationSequence"), false);
  assert.ok(safe.clues.every(clue => ["up","down","left","right"].includes(clue.direction)));
  assert.equal(safe.rotationCount, challenge.rotationSequence.length);
  assert.equal(safe.clues.length, 6);
});

test("all rotation clues are attached to real vault faces", () => {
  for (let box = 1; box <= MAX_VAULTS; box++) {
    const challenge = createChallenge(box);
    assert.equal(challenge.clues.length, 6);
    assert.deepEqual(challenge.clues.map(clue => clue.side), ["front","right","back","left","top","bottom"]);
  }
});

const HiddenMindRotation = require("../public/js/hidden-mind-rotation");
test("arrow controls rotate the expected face to the front", () => {
 const front={x:0,y:0,z:1};
 const up=HiddenMindRotation.transformVector(HiddenMindRotation.rotate(HiddenMindRotation.IDENTITY,"up"),front);
 const down=HiddenMindRotation.transformVector(HiddenMindRotation.rotate(HiddenMindRotation.IDENTITY,"down"),front);
 const left=HiddenMindRotation.transformVector(HiddenMindRotation.rotate(HiddenMindRotation.IDENTITY,"left"),front);
 const right=HiddenMindRotation.transformVector(HiddenMindRotation.rotate(HiddenMindRotation.IDENTITY,"right"),front);
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 close(up.x,0);close(up.y,1);close(up.z,0);
 close(down.x,0);close(down.y,-1);close(down.z,0);
 close(left.x,1);close(left.y,0);close(left.z,0);
 close(right.x,-1);close(right.y,0);close(right.z,0);
});
test("four quarter-turns restore the original cube orientation",()=>{
 for(const direction of ["up","down","left","right"]){let q=HiddenMindRotation.IDENTITY;for(let i=0;i<4;i++)q=HiddenMindRotation.rotate(q,direction);assert.equal(HiddenMindRotation.toMatrix3d(q),"matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)");}
});
