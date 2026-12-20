const test = require("node:test");
const assert = require("node:assert/strict");
const { validateGroupMessageUploads } = require("../utils/groupMessageUploadValidation");

// Small genuine file signatures; file-type reads the container/header, not the filename.
const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const jpeg = Buffer.from("ffd8ffe000104a4649460001", "hex");
const gif = Buffer.from("47494638396101000100", "hex");

test("accepts genuine image signatures that match the declared MIME type", async () => {
  for (const [buffer, mimetype] of [[png, "image/png"], [jpeg, "image/jpeg"], [gif, "image/gif"]]) {
    const result = await validateGroupMessageUploads({ image: [{ buffer, mimetype }] });
    assert.equal(result.valid, true, mimetype);
  }
});

test("rejects a text payload disguised as an image", async () => {
  const result = await validateGroupMessageUploads({
    image: [{ buffer: Buffer.from("not really an image"), mimetype: "image/png" }]
  });
  assert.equal(result.valid, false);
});

test("rejects an image whose detected type differs from the declared MIME type", async () => {
  const result = await validateGroupMessageUploads({ image: [{ buffer: png, mimetype: "image/jpeg" }] });
  assert.equal(result.valid, false);
});

test("rejects empty and malformed upload buffers", async () => {
  assert.equal((await validateGroupMessageUploads({ image: [{ buffer: Buffer.alloc(0), mimetype: "image/png" }] })).valid, false);
  assert.equal((await validateGroupMessageUploads({ voice: [{ buffer: "bad", mimetype: "audio/mp4" }] })).valid, false);
});

test("accepts an empty files object for text-only group messages", async () => {
  assert.deepEqual(await validateGroupMessageUploads(undefined), { valid: true });
});
