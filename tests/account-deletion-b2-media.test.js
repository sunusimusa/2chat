const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const b2Deletes = [];
const cloudinaryDeletes = [];
const fakeBackblaze = {
    deleteVideoFromB2: async key => {
        b2Deletes.push(key);
    }
};
const fakeCloudinary = {
    uploader: {
        destroy: async (publicId, options) => {
            cloudinaryDeletes.push({ publicId, options });
            return { result: "ok" };
        }
    }
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request.startsWith("../models/")) return {};
    if (request === "../config/cloudinary") return fakeCloudinary;
    if (request === "../config/backblaze") return fakeBackblaze;
    return originalLoad.call(this, request, parent, isMain);
};

let removeStoredMedia;
try {
    ({ removeStoredMedia } = require("../workers/accountDeletionWorker"));
} finally {
    Module._load = originalLoad;
}

test("B2 media marker deletes exactly its validated object key", async () => {
    b2Deletes.length = 0;
    await removeStoredMedia("b2://2chat/posts/images/photo-1.jpg", "image");
    assert.deepEqual(b2Deletes, ["2chat/posts/images/photo-1.jpg"]);
});

test("malformed B2 keys are rejected before any delete request", async () => {
    b2Deletes.length = 0;
    await assert.rejects(
        removeStoredMedia("b2://2chat/posts/../private/photo.jpg", "image"),
        /Invalid B2 media key/
    );
    await assert.rejects(
        removeStoredMedia("b2://", "image"),
        /Invalid B2 media key/
    );
    assert.deepEqual(b2Deletes, []);
});

test("legacy Cloudinary image URLs retain image cleanup", async () => {
    cloudinaryDeletes.length = 0;
    await removeStoredMedia(
        "https://res.cloudinary.com/demo/image/upload/v1234567890/2chat/avatars/user.jpg",
        "image"
    );
    assert.deepEqual(cloudinaryDeletes, [{
        publicId: "2chat/avatars/user",
        options: { resource_type: "image", invalidate: true }
    }]);
});

test("legacy Cloudinary video URLs retain video cleanup", async () => {
    cloudinaryDeletes.length = 0;
    await removeStoredMedia(
        "https://res.cloudinary.com/demo/video/upload/v1234567890/2chat/shorts/clip.mp4",
        "video"
    );
    assert.deepEqual(cloudinaryDeletes, [{
        publicId: "2chat/shorts/clip",
        options: { resource_type: "video", invalidate: true }
    }]);
});

test("unrecognized external URLs are ignored rather than sent to a storage provider", async () => {
    cloudinaryDeletes.length = 0;
    b2Deletes.length = 0;
    await removeStoredMedia("https://example.com/user-upload.jpg", "image");
    assert.deepEqual(cloudinaryDeletes, []);
    assert.deepEqual(b2Deletes, []);
});
