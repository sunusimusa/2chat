"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function loadController({ videos = [], total = videos.length } = {}) {
  let capturedFilter;
  let capturedSkip;
  let capturedLimit;
  const ShortVideo = {
    find(filter) {
      capturedFilter = filter;
      return {
        select() { return this; },
        sort() { return this; },
        skip(value) { capturedSkip = value; return this; },
        limit(value) { capturedLimit = value; return this; },
        lean: async () => videos
      };
    },
    async countDocuments(filter) {
      assert.equal(filter, capturedFilter);
      return total;
    }
  };
  const mockRequire = name => {
    if (name === "../models/ShortVideo") return ShortVideo;
    if (name === "../models/User") return {};
    if (name === "../config/cloudinary") return {};
    if (name === "../config/backblaze") return {
      uploadVideoToB2: async () => ({}),
      deleteVideoFromB2: async () => {},
      addPlaybackUrls: async value => value
    };
    if (name === "node:path") return path;
    if (name === "node:fs/promises") return {};
    if (name === "node:crypto") return require("node:crypto");
    return {};
  };
  const moduleObject = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, "../controllers/shortVideoController.js"), "utf8");
  new Function("require", "module", "exports", source)(mockRequire, moduleObject, moduleObject.exports);
  return { controller: moduleObject.exports, getCaptured: () => ({ filter: capturedFilter, skip: capturedSkip, limit: capturedLimit }) };
}
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("Shorts search applies bounded pagination and returns hasMore metadata", async () => {
  const videos = [{ _id: "v1", caption: "hello" }];
  const { controller, getCaptured } = loadController({ videos, total: 45 });
  const res = response();
  await controller.searchShorts({ params: { keyword: "hello" }, query: { page: "2", limit: "20" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.videos, videos);
  assert.deepEqual(res.body.pagination, { page: 2, limit: 20, total: 45, hasMore: true });
  assert.equal(getCaptured().skip, 20);
  assert.equal(getCaptured().limit, 20);
  assert.equal(getCaptured().filter.$and[1].moderationStatus, "approved");
});

test("Shorts search clamps invalid pagination and escapes regex input", async () => {
  const { controller, getCaptured } = loadController();
  const res = response();
  await controller.searchShorts({ params: { keyword: ".*" }, query: { page: "-4", limit: "999" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.pagination.page, 1);
  assert.equal(res.body.pagination.limit, 30);
  assert.equal(getCaptured().skip, 0);
  assert.equal(getCaptured().limit, 30);
  assert.equal(getCaptured().filter.$and[0].$or[0].caption.$regex, "\\.\\*");
});

test("Shorts search rejects too-short and too-long keywords", async () => {
  const { controller } = loadController();
  for (const keyword of ["x", "a".repeat(51)]) {
    const res = response();
    await controller.searchShorts({ params: { keyword }, query: {} }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
  }
});
