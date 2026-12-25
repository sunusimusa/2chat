"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../controllers/userController.js"), "utf8");

function loadController({ me, blockedMe, users }) {
  let capturedFilter;
  const User = {
    findById() { return { select() { return Promise.resolve(me); } }; },
    async distinct() { return blockedMe; },
    async countDocuments() { return users.length; },
    find(filter) {
      capturedFilter = filter;
      return {
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => users
      };
    }
  };
  const mockRequire = name => {
    if (name === "../utils/phoneHash") return { hashPhone: value => "hash:" + value };
    if (name === "../models/User") return User;
    if (name === "mongoose") return { Types: { ObjectId: { isValid: () => true } } };
    if (name === "../models/Notification") return {};
    if (name === "../utils/userProfileResponse") return { toUserProfileResponse: value => value };
    return {};
  };
  const moduleObject = { exports: {} };
  new Function("require", "module", "exports", source)(mockRequire, moduleObject, moduleObject.exports);
  return { controller: moduleObject.exports, getFilter: () => capturedFilter };
}
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("people search excludes self and both directions of blocked users and returns follow state", async () => {
  const me = { _id: "me", username: "sunusi", blockedUsers: ["blocked-by-me"], following: ["alreadyfollowed"], contactPhoneHashes: [] };
  const { controller, getFilter } = loadController({
    me, blockedMe: ["blocked-me"],
    users: [
      { _id: "u1", username: "alreadyfollowed", bio: "Hello", following: [] },
      { _id: "u2", username: "newperson", bio: "Welcome", following: [] }
    ]
  });
  const res = response();
  await controller.searchUsers({ user: { _id: "me", username: "sunusi" }, params: { keyword: "new" }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(getFilter()._id.$nin, ["me", "blocked-by-me", "blocked-me"]);
  assert.equal(res.body.users[0].isFollowing, true);
  assert.equal(res.body.users[1].isFollowing, false);
  assert.deepEqual(res.body.pagination, { currentPage: 1, totalPages: 1, totalUsers: 2, hasNextPage: false, hasPreviousPage: false });
  assert.equal("phoneNumber" in res.body.users[0], false);
  assert.equal("contactPhoneHashes" in res.body.users[0], false);
});

test("people search rejects malformed keyword lengths before database lookup", async () => {
  const { controller } = loadController({ me: null, blockedMe: [], users: [] });
  const res = response();
  await controller.searchUsers({ user: { _id: "me", username: "sunusi" }, params: { keyword: "x" }, query: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});
