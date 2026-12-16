"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const IntentCard = require("../models/IntentCard");
const ConnectionRequest = require("../models/ConnectionRequest");
const User = require("../models/User");
const controller = require("../controllers/intentNetworkController");
const ProfessionalConnection = require("../models/ProfessionalConnection");
const professionalConnectionController = require("../controllers/professionalConnectionController");
const ExpertProfile = require("../models/ExpertProfile");
const expertController = require("../controllers/expertController");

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
    [User, { findOne: () => ({ select: async () => { recipientLookupCalled = true; return null; } }) }]
  ], async () => {
    const res = response();
    await controller.sendConnectionRequest({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "requester", username: "member-b", blockedUsers: [] },
      body: {}
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(recipientLookupCalled, true);
  });
});

test("followers-only cards reject non-followers", async () => {
  let createCalled = false;
  await withStubs([
    [IntentCard, { findOne: async () => ({
      _id: "card-1", owner: "owner-a", status: "active",
      visibility: "followers", expiresAt: null
    }) }],
    [User, { findOne: () => ({ select: async () => ({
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
    [User, { findOne: () => ({ select: async () => ({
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
    findOne: filter => { query = filter; return { lean: async () => null }; },
    findOneAndUpdate: async () => { throw new Error("Must not update an unauthorized request."); }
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


test("Intent Card creation rejects invalid categories before writing", async () => {
  let createCalled = false;
  await withStubs([[IntentCard, { create: async () => { createCalled = true; } }]], async () => {
    const res = response();
    await controller.createIntentCard({
      user: { _id: "member-a" },
      body: { headline: "Need a mentor", need: "Help me learn coding", category: "admin", collaborationMode: "mentor" }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(createCalled, false);
  });
});

test("Intent Card creation rejects unsupported languages before writing", async () => {
  let createCalled = false;
  await withStubs([[IntentCard, { create: async () => { createCalled = true; } }]], async () => {
    const res = response();
    await controller.createIntentCard({
      user: { _id: "member-a" },
      body: {
        headline: "Need a mentor", need: "Help me learn coding",
        category: "technology", collaborationMode: "mentor",
        languages: ["ha", "en", "xx"]
      }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(createCalled, false);
  });
});

test("Intent Card creation rejects expired dates before writing", async () => {
  let createCalled = false;
  await withStubs([[IntentCard, { create: async () => { createCalled = true; } }]], async () => {
    const res = response();
    await controller.createIntentCard({
      user: { _id: "member-a" },
      body: {
        headline: "Need a mentor", need: "Help me learn coding",
        category: "technology", collaborationMode: "mentor",
        expiresAt: "2020-01-01T00:00:00.000Z"
      }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(createCalled, false);
  });
});

test("Intent Card updates reject unsupported statuses without saving", async () => {
  let saveCalled = false;
  const card = { save: async () => { saveCalled = true; } };
  await withStubs([[IntentCard, { findOne: async () => card }]], async () => {
    const res = response();
    await controller.updateMyIntentCard({
      params: { cardId: "507f1f77bcf86cd799439011" },
      user: { _id: "owner-a" },
      body: { status: "deleted" }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(saveCalled, false);
  });
});


test("authentication middleware runs before every Intent Network endpoint", () => {
  const express = require("express");
  const protect = require("../middleware/auth");
  const router = require("../routes/intentNetworkRoutes");

  assert.equal(typeof express.Router, "function");
  assert.equal(router.stack[0].handle, protect);
  for (const layer of router.stack) {
    if (!layer.route) continue;
    assert.equal(layer.route.stack.length >= 1, true);
  }
});

test("creation, discovery, and connection-request routes apply rate limits before controllers", () => {
  const router = require("../routes/intentNetworkRoutes");
  const expected = [
    ["/cards", "post"],
    ["/cards/:cardId/matches", "get"],
    ["/cards/:cardId/requests", "post"]
  ];

  for (const [path, method] of expected) {
    const layer = router.stack.find(item =>
      item.route && item.route.path === path && item.route.methods[method]
    );
    assert.ok(layer, `Expected ${method.toUpperCase()} ${path} route`);
    assert.equal(layer.route.stack.length, 2);
    assert.notEqual(layer.route.stack[0].handle, layer.route.stack[1].handle);
  }
});

test("Intent Network rate limits use the intended windows, thresholds, and standard headers", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(
    path.join(__dirname, "../routes/intentNetworkRoutes.js"),
    "utf8"
  );

  assert.match(source, /windowMs:\s*60\s*\*\s*60\s*\*\s*1000,\s*limit:\s*5/);
  assert.match(source, /windowMs:\s*15\s*\*\s*60\s*\*\s*1000,\s*limit:\s*30/);
  assert.match(source, /windowMs:\s*60\s*\*\s*60\s*\*\s*1000,\s*limit:\s*10/);
  assert.equal((source.match(/standardHeaders:\s*true/g) || []).length, 3);
  assert.equal((source.match(/legacyHeaders:\s*false/g) || []).length, 3);
});


test("members can remove an accepted professional connection using a safely escaped username", async () => {
  let userQuery;
  let connectionQuery;
  let connectionUpdate;
  await withStubs([
    [User, {
      findOne: query => {
        userQuery = query;
        return { select: async () => ({ _id: "target-user" }) };
      }
    }],
    [ProfessionalConnection, {
      findOneAndUpdate: async (query, update) => {
        connectionQuery = query;
        connectionUpdate = update;
        return { _id: "connection-1" };
      }
    }]
  ], async () => {
    const res = response();
    await professionalConnectionController.removeConnection({
      params: { username: "sunusi.+" },
      user: { _id: "current-user" }
    }, res);

    assert.equal(userQuery.username.$regex, "^sunusi\\.\\+$");
    assert.equal(userQuery.username.$options, "i");
    assert.deepEqual(connectionQuery.$or, [
      { requester: "current-user", recipient: "target-user" },
      { requester: "target-user", recipient: "current-user" }
    ]);
    assert.equal(connectionQuery.status, "accepted");
    assert.equal(connectionUpdate.$set.status, "removed");
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { success: true, status: "none" });
  });
});

test("removing a connection returns 404 when no accepted connection exists", async () => {
  await withStubs([
    [User, {
      findOne: () => ({ select: async () => ({ _id: "target-user" }) })
    }],
    [ProfessionalConnection, {
      findOneAndUpdate: async () => null
    }]
  ], async () => {
    const res = response();
    await professionalConnectionController.removeConnection({
      params: { username: "member-a" },
      user: { _id: "current-user" }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Connection not found.");
  });
});


test("network lists hide connections and invitations when either member has blocked the other", async () => {
  const records = [
    {
      _id: "blocked-incoming", status: "accepted",
      requester: { _id: "blocked-a", username: "blockedA", blockedUsers: ["viewer"] },
      recipient: { _id: "viewer", username: "viewer", blockedUsers: [] }
    },
    {
      _id: "blocked-outgoing", status: "pending",
      requester: { _id: "viewer", username: "viewer", blockedUsers: [] },
      recipient: { _id: "blocked-b", username: "blockedB", blockedUsers: ["viewer"] }
    },
    {
      _id: "visible-connection", status: "accepted",
      requester: { _id: "viewer", username: "viewer", blockedUsers: [] },
      recipient: { _id: "member-c", username: "memberC", firstName: "Member", avatar: "/c.png", blockedUsers: [] }
    }
  ];
  const query = {
    sort() { return this; },
    limit() { return this; },
    populate() { return this; },
    lean: async () => records
  };
  await withStubs([[ProfessionalConnection, { find: () => query }]], async () => {
    const res = response();
    await professionalConnectionController.listMyNetwork({
      user: { _id: "viewer", blockedUsers: [] }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.invitations, []);
    assert.equal(res.body.connections.length, 1);
    assert.equal(res.body.connections[0].member.username, "memberC");
    assert.equal(Object.hasOwn(res.body.connections[0].member, "blockedUsers"), false);
  });
});

test("an Intent Network request cannot be accepted after either member blocks the other", async () => {
  let updateCalled = false;
  const pending = { requester: "requester-a", recipient: "recipient-b" };
  const query = { lean: async () => pending };
  const userQuery = { select() { return this; }, lean: async () => [
    { _id: "requester-a", blockedUsers: ["recipient-b"] },
    { _id: "recipient-b", blockedUsers: [] }
  ] };
  await withStubs([
    [ConnectionRequest, {
      findOne: () => query,
      findOneAndUpdate: async () => { updateCalled = true; return pending; }
    }],
    [User, { find: () => userQuery }]
  ], async () => {
    const res = response();
    await controller.respondConnectionRequest({
      params: { requestId: "507f1f77bcf86cd799439011" },
      user: { _id: "recipient-b" },
      body: { status: "accepted" }
    }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.success, false);
    assert.equal(updateCalled, false);
  });
});

test("an Intent Network request cannot be accepted if either account is unavailable", async () => {
  let updateCalled = false;
  const pending = { requester: "requester-a", recipient: "recipient-b" };
  const query = { lean: async () => pending };
  const userQuery = { select() { return this; }, lean: async () => [{ _id: "recipient-b", blockedUsers: [] }] };
  await withStubs([
    [ConnectionRequest, {
      findOne: () => query,
      findOneAndUpdate: async () => { updateCalled = true; return pending; }
    }],
    [User, { find: () => userQuery }]
  ], async () => {
    const res = response();
    await controller.respondConnectionRequest({
      params: { requestId: "507f1f77bcf86cd799439011" },
      user: { _id: "recipient-b" },
      body: { status: "accepted" }
    }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(updateCalled, false);
  });
});


test("editing an expert profile does not erase a verification decision", async () => {
  let update;
  await withStubs([[ExpertProfile, {
    findOneAndUpdate: async (filter, changes) => {
      update = changes;
      return { _id: "expert-1", verificationStatus: "verified" };
    }
  }]], async () => {
    const res = response();
    await expertController.createOrUpdateProfile({
      user: { _id: "member-a" },
      body: {
        title: "Web Development Mentor",
        category: "technology",
        skills: ["JavaScript"],
        description: "I teach practical web development to beginners.",
        experienceLevel: "professional",
        experienceYears: 5,
        teachingLevels: ["beginner"],
        languages: ["en"],
        serviceMode: "free"
      }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(Object.hasOwn(update.$set, "verificationStatus"), false);
    assert.equal(update.$setOnInsert.user, "member-a");
  });
});


test("connection request history exposes only verified booleans and renders badges conditionally", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const controller = fs.readFileSync(path.join(__dirname, "../controllers/intentNetworkController.js"), "utf8");
  const client = fs.readFileSync(path.join(__dirname, "../public/js/intent-network.js"), "utf8");
  assert.match(controller, /verificationStatus: "verified"/);
  assert.match(controller, /requesterIsVerified:/);
  assert.match(controller, /recipientIsVerified:/);
  assert.match(client, /r\.requesterIsVerified\?/);
  assert.match(client, /r\.recipientIsVerified\?/);
  assert.match(client, /request-verified-badge/);
});
