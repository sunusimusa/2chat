"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const IntentCard = require("../models/IntentCard");
const ConnectionRequest = require("../models/ConnectionRequest");
const User = require("../models/User");
const controller = require("../controllers/intentNetworkController");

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

test("a user cannot update another member's Intent Card", async () => {
  await withStubs([[IntentCard, { findOne: async () => null }]], async () => {
    const res = response();
    await controller.updateMyIntentCard({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "owner-b" },
      body: { headline: "Attempted takeover" }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
  });
});

test("a user cannot delete another member's Intent Card", async () => {
  await withStubs([[IntentCard, { findOneAndDelete: async () => null }]], async () => {
    const res = response();
    await controller.deleteMyIntentCard({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "owner-b" }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
  });
});

test("private Intent Cards cannot receive connection requests", async () => {
  let recipientLookupCalled = false;
  await withStubs([
    [IntentCard, { findOne: async () => ({
      _id: "card-1", owner: "owner-a", status: "active",
      visibility: "private", expiresAt: null
    }) }],
    [User, { findOne: async () => ({ select: async () => { recipientLookupCalled = true; return null; } }) }]
  ], async () => {
    const res = response();
    await controller.sendConnectionRequest({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "requester", username: "member-b", blockedUsers: [] },
      body: {}
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(recipientLookupCalled, false);
  });
});

test("followers-only cards reject non-followers", async () => {
  let createCalled = false;
  await withStubs([
    [IntentCard, { findOne: async () => ({
      _id: "card-1", owner: "owner-a", status: "active",
      visibility: "followers", expiresAt: null
    }) }],
    [User, { findOne: async () => ({ select: async () => ({
      _id: "owner-a", username: "member-a", followers: [], blockedUsers: []
    }) }) }],
    [ConnectionRequest, { create: async () => { createCalled = true; } }]
  ], async () => {
    const res = response();
    await controller.sendConnectionRequest({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "requester", username: "member-b", blockedUsers: [] },
      body: {}
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(createCalled, false);
  });
});

test("a blocked member cannot receive a connection request", async () => {
  let createCalled = false;
  await withStubs([
    [IntentCard, { findOne: async () => ({
      _id: "card-1", owner: "owner-a", status: "active",
      visibility: "public", expiresAt: null
    }) }],
    [User, { findOne: async () => ({ select: async () => ({
      _id: "owner-a", username: "member-a", followers: [],
      blockedUsers: ["requester"]
    }) }) }],
    [ConnectionRequest, { create: async () => { createCalled = true; } }]
  ], async () => {
    const res = response();
    await controller.sendConnectionRequest({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "requester", username: "member-b", blockedUsers: [] },
      body: {}
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(createCalled, false);
  });
});

test("only the intended recipient can accept or decline a pending request", async () => {
  let query;
  await withStubs([[ConnectionRequest, {
    findOneAndUpdate: async filter => { query = filter; return null; }
  }]], async () => {
    const res = response();
    await controller.respondConnectionRequest({
      params: { requestId: "507f1f77bcf86cd799439011" },
      user: { _id: "not-the-recipient" },
      body: { status: "accepted" }
    }, res);
    assert.equal(query.recipient, "not-the-recipient");
    assert.equal(query.status, "pending");
    assert.equal(res.statusCode, 404);
  });
});

test("only the original requester can cancel a pending request", async () => {
  let query;
  await withStubs([[ConnectionRequest, {
    findOneAndUpdate: async filter => { query = filter; return null; }
  }]], async () => {
    const res = response();
    await controller.cancelConnectionRequest({
      params: { requestId: "507f1f77bcf86cd799439011" },
      user: { _id: "not-the-requester" }
    }, res);
    assert.equal(query.requester, "not-the-requester");
    assert.equal(query.status, "pending");
    assert.equal(res.statusCode, 404);
  });
});

test("request responses reject statuses outside accepted and declined", async () => {
  let updateCalled = false;
  await withStubs([[ConnectionRequest, {
    findOneAndUpdate: async () => { updateCalled = true; return null; }
  }]], async () => {
    const res = response();
    await controller.respondConnectionRequest({
      params: { requestId: "507f1f77bcf86cd799439011" },
      user: { _id: "recipient" },
      body: { status: "cancelled" }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(updateCalled, false);
  });
});
