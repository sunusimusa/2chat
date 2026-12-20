const test = require("node:test");
const assert = require("node:assert/strict");
const { parseOptionalMessageLimit } = require("../utils/groupMessagePagination");

test("omitted limit preserves legacy unbounded history contract", () => {
  assert.deepEqual(parseOptionalMessageLimit(undefined), {
    provided: false, valid: true, limit: null
  });
});

test("accepts positive integer limits", () => {
  assert.deepEqual(parseOptionalMessageLimit("50"), {
    provided: true, valid: true, limit: 50
  });
});

test("caps large limits at 100", () => {
  assert.deepEqual(parseOptionalMessageLimit("5000"), {
    provided: true, valid: true, limit: 100
  });
});

test("rejects zero, negative, fractional and non-numeric limits", () => {
  for (const value of ["0", "-1", "1.5", "abc", ""]) {
    assert.equal(parseOptionalMessageLimit(value).valid, false, value);
  }
});
