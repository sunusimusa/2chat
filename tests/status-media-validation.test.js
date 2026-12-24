"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateStatusMedia, MAX_STATUS_MEDIA_BYTES } = require("../utils/statusMediaValidation");

function dataUri(mime, bytes) {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

test("accepts valid JPEG, PNG, GIF, WebP, MP4 and WebM signatures", () => {
  const samples = [
    ["image", "image/jpeg", [0xff, 0xd8, 0xff, 0x00]],
    ["image", "image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
    ["image", "image/gif", Buffer.from("GIF89a")],
    ["image", "image/webp", Buffer.from("RIFF0000WEBP")],
    ["video", "video/mp4", Buffer.from("0000ftypisom")],
    ["video", "video/webm", [0x1a, 0x45, 0xdf, 0xa3, 0x00]]
  ];
  for (const [type, mime, bytes] of samples) {
    assert.equal(validateStatusMedia(dataUri(mime, bytes), type).valid, true, mime);
  }
});

test("rejects text disguised as an image and mismatched media types", () => {
  assert.equal(validateStatusMedia(dataUri("image/png", Buffer.from("not an image")), "image").valid, false);
  assert.equal(validateStatusMedia(dataUri("image/png", [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), "video").valid, false);
});

test("rejects malformed, empty, unsupported and non-base64 data URIs", () => {
  for (const value of ["", "hello", "data:image/png;base64,@@@", "data:image/svg+xml;base64,PHN2Zz4="]) {
    assert.equal(validateStatusMedia(value, "image").valid, false);
  }
});

test("rejects payloads larger than the server-side limit", () => {
  const bytes = Buffer.alloc(MAX_STATUS_MEDIA_BYTES + 1);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(validateStatusMedia(dataUri("image/png", bytes), "image").valid, false);
});
