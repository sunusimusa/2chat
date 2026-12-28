const test = require("node:test");
const assert = require("node:assert/strict");
const { TARGETS, buildCloudinaryCountPipeline, buildCloudinaryInventoryPipeline } = require("../scripts/audit-cloudinary-media");

test("inventory covers the expected B2-migrated media fields", () => {
    const fields = new Map(TARGETS.map(item => [item.model, item.fields]));
    assert.deepEqual(fields.get("User"), ["avatar", "cover"]);
    assert.deepEqual(fields.get("Post"), ["image", "images", "video"]);
    assert.deepEqual(fields.get("Message"), ["image", "images", "voice", "replyImage", "replyVoice"]);
    assert.deepEqual(fields.get("GroupMessage"), ["image", "voice", "replyImage"]);
    assert.deepEqual(fields.get("PagePost"), ["mediaUrl"]);
    assert.deepEqual(fields.get("Status"), ["media", "avatar"]);
    assert.deepEqual(fields.get("ShortVideo"), ["video", "avatar"]);
});

test("inventory pipeline unwinds arrays and counts individual Cloudinary URL values", () => {
    const pipeline = buildCloudinaryCountPipeline("images");
    assert.equal(pipeline.length, 4);
    assert.deepEqual(pipeline[0], {
        $project: {
            values: {
                $cond: [
                    { $isArray: "$images" },
                    "$images",
                    ["$images"]
                ]
            }
        }
    });
    assert.deepEqual(pipeline[1], { $unwind: "$values" });
    assert.deepEqual(pipeline[2], {
        $match: {
            values: {
                $type: "string",
                $regex: "cloudinary\\.com",
                $options: "i"
            }
        }
    });
    assert.deepEqual(pipeline[3], { $count: "urls" });
});

test("inventory pipeline rejects unsafe field expressions", () => {
    assert.throws(() => buildCloudinaryCountPipeline("images.$where"), /Invalid media field/);
    assert.throws(() => buildCloudinaryCountPipeline("$secret"), /Invalid media field/);
});

test("inventory groups field counts into one bounded facet pipeline per collection", () => {
    const pipeline = buildCloudinaryInventoryPipeline(["image", "images"]);
    assert.equal(pipeline.length, 1);
    assert.deepEqual(Object.keys(pipeline[0].$facet), ["image", "images"]);
    assert.deepEqual(pipeline[0].$facet.images, buildCloudinaryCountPipeline("images"));
});

test("inventory facet rejects empty or unsafe field lists", () => {
    assert.throws(() => buildCloudinaryInventoryPipeline([]), /At least one media field/);
    assert.throws(() => buildCloudinaryInventoryPipeline(["images.$where"]), /Invalid media field/);
});
