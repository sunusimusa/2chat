const test = require("node:test");
const assert = require("node:assert/strict");
const { toNativeNotification } = require("../utils/nativeNotificationResponse");

test("native notification response exposes only fields used by the client", () => {
  const createdAt = new Date("2026-12-21T10:00:00.000Z");
  const result = toNativeNotification({
    _id: "notification-1",
    text: "A user followed you",
    read: false,
    createdAt,
    receiver: "sunusi",
    sender: "private-sender-id",
    email: "private@example.com",
    internalFlag: true,
    __v: 4
  });

  assert.deepEqual(result, {
    _id: "notification-1",
    text: "A user followed you",
    read: false,
    createdAt
  });
  for (const key of ["receiver", "sender", "email", "internalFlag", "__v"]) {
    assert.equal(Object.hasOwn(result, key), false, key + " must not be exposed");
  }
});

test("native notification serializer safely handles absent records", () => {
  assert.equal(toNativeNotification(null), null);
  assert.equal(toNativeNotification(undefined), null);
});
