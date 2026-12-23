const test = require("node:test");
const assert = require("node:assert/strict");

const User = require("../models/User");
const controller = require("../controllers/authController");

const responseHarness = () => {
  let statusCode = 200;
  let body;
  return {
    res: {
      status(code) { statusCode = code; return this; },
      json(value) { body = value; return this; }
    },
    result: () => ({ statusCode, body })
  };
};

test("unregisterFcmToken removes only the requested token from the authenticated user", async () => {
  const original = User.findByIdAndUpdate;
  let captured;
  User.findByIdAndUpdate = async (...args) => {
    captured = args;
    return { _id: "user-1" };
  };

  try {
    const harness = responseHarness();
    await controller.unregisterFcmToken({
      user: { _id: "user-1" },
      body: { token: " device-token-1 " }
    }, harness.res);

    assert.deepEqual(captured, [
      { _id: "user-1" },
      { $pull: { fcmTokens: "device-token-1" } },
      { new: true, runValidators: true }
    ]);
    assert.deepEqual(harness.result(), {
      statusCode: 200,
      body: { success: true, message: "FCM token unregistered successfully" }
    });
  } finally {
    User.findByIdAndUpdate = original;
  }
});

test("unregisterFcmToken rejects malformed tokens without querying the database", async () => {
  const original = User.findByIdAndUpdate;
  let queried = false;
  User.findByIdAndUpdate = async () => { queried = true; return null; };

  try {
    const harness = responseHarness();
    await controller.unregisterFcmToken({
      user: { _id: "user-1" },
      body: { token: " " }
    }, harness.res);

    assert.equal(harness.result().statusCode, 400);
    assert.equal(harness.result().body.success, false);
    assert.equal(queried, false);
  } finally {
    User.findByIdAndUpdate = original;
  }
});

test("unregisterFcmToken returns not found when the authenticated account no longer exists", async () => {
  const original = User.findByIdAndUpdate;
  User.findByIdAndUpdate = async () => null;

  try {
    const harness = responseHarness();
    await controller.unregisterFcmToken({
      user: { _id: "missing-user" },
      body: { token: "device-token-1" }
    }, harness.res);

    assert.equal(harness.result().statusCode, 404);
    assert.equal(harness.result().body.success, false);
  } finally {
    User.findByIdAndUpdate = original;
  }
});

test("unregisterFcmToken returns a generic server error without exposing internals", async () => {
  const original = User.findByIdAndUpdate;
  User.findByIdAndUpdate = async () => { throw new Error("database-secret"); };

  try {
    const harness = responseHarness();
    await controller.unregisterFcmToken({
      user: { _id: "user-1" },
      body: { token: "device-token-1" }
    }, harness.res);

    assert.equal(harness.result().statusCode, 500);
    assert.deepEqual(harness.result().body, {
      success: false,
      message: "Unable to unregister FCM token"
    });
  } finally {
    User.findByIdAndUpdate = original;
  }
});
