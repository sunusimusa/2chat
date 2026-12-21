const test = require("node:test");
const assert = require("node:assert/strict");

const Notification = require("../models/Notification");
const controller = require("../controllers/notificationController");

test("getNotifications scopes records to authenticated user and selects only UI fields", async () => {
  const originalFind = Notification.find;
  const calls = [];
  const record = {
    _id: "notification-1",
    text: "A user followed you",
    read: false,
    createdAt: new Date("2026-12-21T10:00:00.000Z"),
    receiver: "sunusi",
    sender: "private-sender",
    internalFlag: true
  };

  Notification.find = (filter) => {
    calls.push({ filter });
    return {
      select(fields) {
        calls.push({ fields });
        return this;
      },
      sort(order) {
        calls.push({ order });
        return this;
      },
      lean() {
        calls.push({ lean: true });
        return Promise.resolve([record]);
      }
    };
  };

  try {
    let statusCode = 200;
    let body;
    const req = { user: { username: "sunusi" }, params: { username: "someone-else" } };
    const res = {
      status(code) { statusCode = code; return this; },
      json(value) { body = value; return this; }
    };

    await controller.getNotifications(req, res);

    assert.equal(statusCode, 200);
    assert.deepEqual(calls[0], { filter: { receiver: "sunusi" } });
    assert.deepEqual(calls[1], { fields: "_id text read createdAt" });
    assert.deepEqual(calls[2], { order: { createdAt: -1 } });
    assert.deepEqual(calls[3], { lean: true });
    assert.deepEqual(body, {
      success: true,
      notifications: [{
        _id: "notification-1",
        text: "A user followed you",
        read: false,
        createdAt: record.createdAt
      }]
    });
  } finally {
    Notification.find = originalFind;
  }
});

test("readNotification updates only a notification owned by authenticated user", async () => {
  const originalFindOneAndUpdate = Notification.findOneAndUpdate;
  let captured;
  Notification.findOneAndUpdate = async (...args) => {
    captured = args;
    return { _id: "notification-1" };
  };

  try {
    let body;
    const req = {
      user: { username: "sunusi" },
      body: { id: "notification-1" }
    };
    const res = {
      status() { return this; },
      json(value) { body = value; return this; }
    };

    await controller.readNotification(req, res);

    assert.deepEqual(captured, [
      { _id: "notification-1", receiver: "sunusi" },
      { read: true },
      { new: true }
    ]);
    assert.deepEqual(body, { success: true });
  } finally {
    Notification.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("readNotification rejects a missing ID without querying the database", async () => {
  const originalFindOneAndUpdate = Notification.findOneAndUpdate;
  let queried = false;
  Notification.findOneAndUpdate = async () => { queried = true; return null; };

  try {
    let statusCode = 200;
    let body;
    const res = {
      status(code) { statusCode = code; return this; },
      json(value) { body = value; return this; }
    };

    await controller.readNotification({ user: { username: "sunusi" }, body: {} }, res);

    assert.equal(statusCode, 400);
    assert.equal(queried, false);
    assert.equal(body.success, false);
  } finally {
    Notification.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
