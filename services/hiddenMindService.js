"use strict";
const crypto = require("node:crypto");

const DIRECTIONS = ["up", "down", "left", "right"];
const SIDES = ["front", "right", "back", "left", "top", "bottom"];
const MARKS = ["◆", "✦", "●", "▲", "✚", "⬟"];

function randomInt(min, max) {
  return crypto.randomInt(min, max + 1);
}

function makePuzzle(box) {
  const difficulty = box <= 6 ? box : box - 5;
  let a, b, answer, expression;
  if (box <= 2) {
    a = randomInt(2, 9 + difficulty);
    b = randomInt(1, 8 + difficulty);
    const subtract = box === 2 && a < b;
    if (subtract) [a, b] = [b, a];
    expression = box === 1 ? a + " + " + b : a + " − " + b;
    answer = box === 1 ? a + b : a - b;
  } else if (box <= 4) {
    a = randomInt(10, 30 + difficulty * 5);
    b = randomInt(2, 9 + difficulty);
    expression = a + " + " + b;
    answer = a + b;
  } else if (box <= 6) {
    a = randomInt(20, 70);
    b = randomInt(3, 12);
    expression = a + " − " + b;
    answer = a - b;
  } else if (box <= 9) {
    a = randomInt(11, 39);
    b = randomInt(12, 28);
    const op = box % 2 ? "×" : "+";
    expression = a + " " + op + " " + b;
    answer = op === "×" ? a * b : a + b;
  } else {
    a = randomInt(12, 45);
    b = randomInt(3, 12);
    const c = randomInt(7, 29);
    expression = "(" + a + " × " + b + ") − " + c;
    answer = a * b - c;
  }
  return { a, b, expression, answer };
}

function createChallenge(box) {
  const puzzle = makePuzzle(box);
  // The required sequence grows at every vault: 3 rotations at Vault 1,
  // up to 12 rotations by Vault 10. Later vaults retain the maximum length.
  const length = Math.min(3 + box - 1, 12);
  // Every face receives an independent clue. The player solves the math
  // code first, then uses answer % 6 as the starting face in SIDES order.
  const clues = SIDES.map((side, index) => ({
    side,
    direction: DIRECTIONS[randomInt(0, 3)],
    mark: MARKS[index]
  }));
  const startIndex = puzzle.answer % SIDES.length;
  const rotationSequence = Array.from(
    { length },
    (_, offset) => clues[(startIndex + offset) % SIDES.length].direction
  );
  return {
    id: crypto.randomUUID(),
    box,
    faceNumber: puzzle.a,
    lockNumber: puzzle.b,
    expression: puzzle.expression,
    answer: puzzle.answer,
    rotationSequence,
    clues,
    issuedAt: new Date()
  };
}

function publicChallenge(challenge) {
  return {
    id: challenge.id,
    box: challenge.box,
    faceNumber: challenge.faceNumber,
    lockNumber: challenge.lockNumber,
    expression: challenge.expression,
    rotationCount: challenge.rotationSequence.length,
    clues: challenge.clues.map(({ side, direction, mark }) => ({ side, direction, mark }))
  };
}

module.exports = { createChallenge, publicChallenge };
