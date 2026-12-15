"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "../controllers/intentNetworkController.js"),
  "utf8"
);

const A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const CARD = "cccccccccccccccccccccccc";
const REQUEST = "dddddddddddddddddddddddd";

function makeResponse() {
  return {
    statusCode: 200,
    data: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; return this; }
  };
}

function harness({ cardVisibility = "public", blocked = false } = {}) {
  const cards = [{
    _id: CARD, owner: B, status: "active", visibility: cardVisibility,
    headline: "Need a partner", need: "Need help with coding",
    category: "technology", collaborationMode: "learn_together",
    expiresAt: null, async save() { return this; }
  }];
  const requests = [{
    _id: REQUEST, intentCard: CARD, requester: A, recipient: B,
    status: "pending", message: ""
  }];
  const recipient = {
    _id: B, username: "memberb", followers: [],
    blockedUsers: blocked ? [A] : []
  };

  const same = (x, y) => String(x) === String(y);
  const matches = (doc, filter) => Object.entries(filter).every(([key, value]) => {
    if (value && typeof value === "object" && "$ne" in value) return !same(doc[key], value.$ne);
    return same(doc[key], value);
  });

  const IntentCard = {
    async create(data) {
      const card = { _id: CARD, ...data, async save() { return this; } };
      cards.push(card);
      return card;
    },
    async findOne(filter) { return cards.find(card => matches(card, filter)) || null; },
    async findOneAndDelete(filter) {
      const index = cards.findIndex(card => matches(card, filter));
      return index < 0 ? null : cards.splice(index, 1)[0];
    }
  };

  const ConnectionRequest = {
    async create(data) {
      const request = { _id: REQUEST, status: "pending", ...data };
      requests.push(request);
      return request;
    },
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const request of requests) {
        if (matches(request, filter)) {
          Object.assign(request, update.$set);
          modifiedCount++;
        }
      }
      return { modifiedCount };
    },
    async findOneAndUpdate(filter, update) {
      const request = requests.find(item => matches(item, filter));
      if (!request) return null;
      Object.assign(request, update.$set);
      return request;
    }
  };

  const User = {
    findOne(filter) {
      const user = same(filter._id, B) && filter.isSuspended?.$ne === true ? recipient : null;
      return { select: async () => user };
    }
  };

  const mockRequire = name => {
    if (name === "mongoose") return { Types: { ObjectId: { isValid: value => /^[a-f0-9]{24}$/i.test(String(value)) } } };
    if (name === "../models/IntentCard") return IntentCard;
    if (name === "../models/ConnectionRequest") return ConnectionRequest;
    if (name === "../models/User") return User;
    if (name === "../utils/intentNetworkMatcher") return require("../utils/intentNetworkMatcher");
    throw new Error("Unexpected module requested: " + name);
  };

  const controllerModule = { exports: {} };
  new Function("require", "module", "exports", source)(
    mockRequire, controllerModule, controllerModule.exports
  );
  return { controller: controllerModule.exports, cards, requests };
}

test("creates Intent Cards as private by default and assigns authenticated owner", async () => {
  const { controller, cards } = harness();
  const res = makeResponse();
  await controller.createIntentCard({
    user: { _id: A },
    body: {
      headline: "Find a coding partner",
      need: "I need help learning JavaScript",
      category: "technology",
      collaborationMode: "learn_together"
    }
  }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(cards.at(-1).visibility, "private");
  assert.equal(String(cards.at(-1).owner), A);
});

test("prevents another account from updating an Intent Card", async () => {
  const { controller, cards } = harness();
  const res = makeResponse();
  await controller.updateMyIntentCard({
    user: { _id: A }, params: { cardId: CARD },
    body: { headline: "Unauthorized change" }
  }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(cards[0].headline, "Need a partner");
});

test("does not allow a private card to receive connection requests", async () => {
  const { controller, requests } = harness({ cardVisibility: "private" });
  const res = makeResponse();
  await controller.sendConnectionRequest({
    user: { _id: A, username: "membera", blockedUsers: [] },
    params: { cardId: CARD }, body: {}
  }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(requests.length, 1);
});

test("does not allow a blocked account to send a connection request", async () => {
  const { controller, requests } = harness({ blocked: true });
  const res = makeResponse();
  await controller.sendConnectionRequest({
    user: { _id: A, username: "membera", blockedUsers: [] },
    params: { cardId: CARD }, body: {}
  }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(requests.length, 1);
});

test("only the intended recipient can accept or decline a request", async () => {
  const { controller, requests } = harness();
  const res = makeResponse();
  await controller.respondConnectionRequest({
    user: { _id: A }, params: { requestId: REQUEST },
    body: { status: "accepted" }
  }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(requests[0].status, "pending");
});

test("only the original requester can cancel a pending request", async () => {
  const { controller, requests } = harness();
  const res = makeResponse();
  await controller.cancelConnectionRequest({
    user: { _id: B }, params: { requestId: REQUEST }
  }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(requests[0].status, "pending");
});

test("rejects unsupported response states", async () => {
  const { controller, requests } = harness();
  const res = makeResponse();
  await controller.respondConnectionRequest({
    user: { _id: B }, params: { requestId: REQUEST },
    body: { status: "cancelled" }
  }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(requests[0].status, "pending");
});
