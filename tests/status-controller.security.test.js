"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Status = require("../models/Status");
const controller = require("../controllers/statusController");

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

test("status creation ignores client-supplied username and avatar", async () => {
  let created;
  await withStubs([[Status, {
    countDocuments: async () => 0,
    create: async value => { created = value; return value; }
  }]], async () => {
    const res = response();
    await controller.createStatus({
      user: { username: "trusted-owner", avatar: "/trusted-avatar.png" },
      body: {
        username: "attacker",
        avatar: "/attacker.png",
        media: "",
        mediaType: "text",
        text: "Hello"
      }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(created.username, "trusted-owner");
    assert.equal(created.avatar, "/trusted-avatar.png");
  });
});

test("status view tracking uses authenticated identity and an atomic duplicate guard", async () => {
  let updateFilter;
  let updateOperation;
  let readQuery;
  const latest = { views: [{ username: "verified-viewer" }] };
  const query = {
    select(fields) { assert.equal(fields, "views"); return this; },
    lean: async () => latest
  };
  await withStubs([[Status, {
    findOne: async value => {
      if (!readQuery) { readQuery = value; return { views: [] }; }
      return query;
    },
    updateOne: async (filter, operation) => {
      updateFilter = filter;
      updateOperation = operation;
      return { matchedCount: 1, modifiedCount: 1 };
    }
  }]], async () => {
    const res = response();
    await controller.viewStatus({
      params: { id: "507f1f77bcf86cd799439011" },
      user: { username: "verified-viewer" },
      body: { username: "spoofed-viewer" }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.views, 1);
    assert.ok(readQuery.expiresAt.$gt instanceof Date);
    assert.deepEqual(updateFilter["views.username"], { $ne: "verified-viewer" });
    assert.equal(updateOperation.$push.views.username, "verified-viewer");
  });
});

test("status creation rejects invalid media type before database write", async () => {
  let createCalled = false;
  await withStubs([[Status, {
    countDocuments: async () => 0,
    create: async () => { createCalled = true; }
  }]], async () => {
    const res = response();
    await controller.createStatus({
      user: { username: "member", avatar: "" },
      body: { media: "data:image/png;base64,AA==", mediaType: "executable" }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(createCalled, false);
  });
});

test("status creation and view routes require authentication middleware", () => {
  const router = require("../routes/statusRoutes");
  for (const [method, path] of [["post", "/create"], ["put", "/view/:id"]]) {
    const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods[method]);
    assert.ok(route, `missing ${method.toUpperCase()} ${path}`);
    assert.ok(route.route.stack.length >= 2, `${method.toUpperCase()} ${path} must include protect middleware`);
  }
});

test("status retrieval rejects malformed IDs without querying the database", async () => {
  let queried = false;
  await withStubs([[Status, { findOne: async () => { queried = true; return null; } }]], async () => {
    const res = response();
    await controller.getStatusById({ params: { id: "not-an-object-id" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(queried, false);
  });
});

test("status view rejects malformed IDs without querying the database", async () => {
  let queried = false;
  await withStubs([[Status, { findOne: async () => { queried = true; return null; } }]], async () => {
    const res = response();
    await controller.viewStatus({
      params: { id: "not-an-object-id" },
      user: { username: "viewer" }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(queried, false);
  });
});
