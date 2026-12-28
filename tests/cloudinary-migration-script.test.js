const test = require("node:test");
const assert = require("node:assert/strict");
const { isCloudinaryUrl, parseLimit } = require("../scripts/migrate-cloudinary-media-to-b2");

test("Cloudinary candidate matcher recognizes normal delivery URLs", () => {
    assert.equal(isCloudinaryUrl("https://res.cloudinary.com/demo/image/upload/photo.jpg"), true);
    assert.equal(isCloudinaryUrl("https://RES.CLOUDINARY.COM/demo/video/upload/clip.mp4"), true);
});

test("Cloudinary candidate matcher rejects non-Cloudinary values", () => {
    assert.equal(isCloudinaryUrl("https://backblazeb2.com/file/photo.jpg"), false);
    assert.equal(isCloudinaryUrl("b2://2chat/media/photo.jpg"), false);
    assert.equal(isCloudinaryUrl(null), false);
});

test("migration batch limit defaults to five and is capped at twenty-five", () => {
    assert.equal(parseLimit([]), 5);
    assert.equal(parseLimit(["--limit=8"]), 8);
    assert.equal(parseLimit(["--limit=100"]), 25);
    assert.throws(() => parseLimit(["--limit=0"]), /between 1 and 25/);
    assert.throws(() => parseLimit(["--limit=abc"]), /between 1 and 25/);
});
