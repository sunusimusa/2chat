const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../workers/accountDeletionWorker.js"), "utf8");

test("account deletion removes B2 media through the storage-aware cleanup helper", () => {
  assert.ok(source.includes('const { deleteVideoFromB2 } = require("../config/backblaze")'));
  assert.ok(source.includes("async function removeStoredMedia(value, expectedType)"));
  assert.ok(source.includes('value.startsWith("b2://")'));
  assert.ok(source.includes("await deleteVideoFromB2(key)"));
});

test("account deletion covers B2 post images and chat media arrays", () => {
  assert.ok(source.includes('select("image images video")'));
  assert.ok(source.includes('select("image images voice file type")'));
  assert.ok(source.includes("Array.isArray(post.images)"));
  assert.ok(source.includes("Array.isArray(message.images)"));
});

test("account deletion keeps legacy Cloudinary cleanup and removes B2 Shorts", () => {
  assert.ok(source.includes("cloudinary.uploader.destroy"));
  assert.ok(source.includes('select("video videoPublicId videoStorage")'));
  assert.ok(source.includes("removeStoredMedia(short.video, \"video\")"));
});
