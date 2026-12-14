"use strict";
const crypto = require("node:crypto");

const MAX_VAULTS = 30;
const DIRECTIONS = ["up", "down", "left", "right"];
const SIDES = ["front", "right", "back", "left", "top", "bottom"];
const MARKS = ["◆", "✦", "●", "▲", "✚", "⬟"];

function randomInt(min, max) {
  return crypto.randomInt(min, max + 1);
}

function makePuzzle(box) {
  let a, b, c, d, answer, expression;
  if (box <= 2) {
    a = randomInt(2, 9 + box);
    b = randomInt(1, 8 + box);
    if (box === 2 && a < b) [a, b] = [b, a];
    expression = box === 1 ? a + " + " + b : a + " − " + b;
    answer = box === 1 ? a + b : a - b;
  } else if (box <= 6) {
    a = randomInt(10, 35 + box * 3);
    b = randomInt(2, 12 + box);
    const subtract = box >= 5;
    if (subtract && a < b) [a, b] = [b, a];
    expression = a + (subtract ? " − " : " + ") + b;
    answer = subtract ? a - b : a + b;
  } else if (box <= 12) {
    a = randomInt(11, 39);
    b = randomInt(12, 28);
    const op = box % 2 ? "×" : "+";
    expression = a + " " + op + " " + b;
    answer = op === "×" ? a * b : a + b;
  } else if (box <= 18) {
    a = randomInt(12, 35);
    b = randomInt(3, 12);
    c = randomInt(8, 45);
    expression = "(" + a + " × " + b + ") + " + c;
    answer = a * b + c;
  } else if (box <= 24) {
    a = randomInt(14, 45);
    b = randomInt(4, 15);
    c = randomInt(3, 12);
    expression = "(" + a + " × " + b + ") − " + c;
    answer = a * b - c;
  } else {
    // Exact division followed by multiplication and subtraction.
    b = randomInt(3, 12);
    c = randomInt(4, 18);
    a = b * randomInt(8, 24);
    d = randomInt(5, 25);
    expression = "(" + a + " ÷ " + b + ") × " + c + " − " + d;
    answer = (a / b) * c - d;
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

module.exports = { MAX_VAULTS, createChallenge, publicChallenge };
