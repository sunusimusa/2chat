"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const FriendRequest = require("../models/FriendRequest");
const User = require("../models/User");
const controller = require("../controllers/friendController");

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

async function withStubs(stubs, run) {
  const originals = [];
  for (const [target, methods] of stubs) {
    for (const [name, implementation] of Object.entries(methods)) {
      originals.push([target, name, target[name]]);
      target[name] = implementation;
    }
  }
  try { await run(); }
  finally {
    for (const [target, name, original] of originals) {
      if (original === undefined) delete target[name];
      else target[name] = original;
    }
  }
}

test("friend routes require authentication middleware", () => {
  const router = require("../routes/friendRoutes");
  for (const [method, path] of [
    ["post", "/send"], ["post", "/accept"], ["post", "/reject"],
    ["get", "/requests/:username"], ["get", "/list/:username"]
  ]) {
    const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods[method]);
    assert.ok(route, `missing ${method.toUpperCase()} ${path}`);
    assert.ok(route.route.stack.length >= 2, `${method.toUpperCase()} ${path} must include protect middleware`);
  }
});

test("friend request sender is taken from authenticated user, not request body", async () => {
  let created;
  await withStubs([
    [User, { findOne: () => ({ select: async () => ({ username: "recipient" }) }) }],
    [FriendRequest, { findOne: async () => null, create: async value => { created = value; return value; } }]
  ], async () => {
    const res = response();
    await controller.sendRequest({
      user: { username: "authenticated-sender" },
      body: { sender: "spoofed-sender", receiver: "recipient" }
    }, res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(created, { sender: "authenticated-sender", receiver: "recipient" });
  });
});

test("friend request listing cannot be used to read another account's inbox", async () => {
  let queried = false;
  await withStubs([[FriendRequest, {
    find: () => { queried = true; return { sort: async () => [] }; }
  }]], async () => {
    const res = response();
    await controller.getRequests({
      user: { username: "alice" },
      params: { username: "bob" }
    }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(queried, false);
  });
});

test("only the authenticated recipient can accept a pending request", async () => {
  let queried;
  await withStubs([[FriendRequest, {
    findOne: async filter => { queried = filter; return null; }
  }]], async () => {
    const res = response();
    await controller.acceptRequest({
      user: { username: "mallory" },
      body: { requestId: "507f1f77bcf86cd799439011" }
    }, res);
    assert.deepEqual(queried, {
      _id: "507f1f77bcf86cd799439011",
      receiver: "mallory",
      status: "pending"
    });
    assert.equal(res.statusCode, 404);
  });
});

test("only the authenticated recipient can reject a pending request", async () => {
  let queried;
  await withStubs([[FriendRequest, {
    findOneAndDelete: async filter => { queried = filter; return null; }
  }]], async () => {
    const res = response();
    await controller.rejectRequest({
      user: { username: "mallory" },
      body: { requestId: "507f1f77bcf86cd799439011" }
    }, res);
    assert.deepEqual(queried, {
      _id: "507f1f77bcf86cd799439011",
      receiver: "mallory",
      status: "pending"
    });
    assert.equal(res.statusCode, 404);
  });
});


test("does not create a reverse pending friend request when one already exists", async () => {
  let lookup = 0;
  let created = false;
  await withStubs([
    [User, { findOne: () => ({ select: async () => ({ username: "recipient" }) }) }],
    [FriendRequest, {
      findOne: async () => (++lookup === 1 ? null : { _id: "incoming-request" }),
      create: async value => { created = true; return value; }
    }]
  ], async () => {
    const res = response();
    await controller.sendRequest({
      user: { username: "authenticated-sender" },
      body: { receiver: "recipient" }
    }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "INCOMING_REQUEST_EXISTS");
    assert.equal(created, false);
  });
});
