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


test("accepts WebM voice recordings reported as audio/webm by MediaRecorder", async () => {
  const webm = Buffer.from("1a45dfa3 9f 42 86 81 01 42 f7 81 01 42 f2 81 04 42 f3 81 08 42 82 84 77 65 62 6d".replace(/\s/g, ""), "hex");
  const result = await validateGroupMessageUploads({ voice: [{ buffer: webm, mimetype: "audio/webm" }] });
  assert.equal(result.valid, true);
});

test("accepts MP4 voice recordings reported as audio/mp4", async () => {
  const mp4 = Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex");
  const result = await validateGroupMessageUploads({ voice: [{ buffer: mp4, mimetype: "audio/mp4" }] });
  assert.equal(result.valid, true);
});
