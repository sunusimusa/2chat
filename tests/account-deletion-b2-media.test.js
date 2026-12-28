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
let removeB2ObjectKey;
let removeShortMedia;
try {
    ({ removeStoredMedia, removeB2ObjectKey, removeShortMedia } = require("../workers/accountDeletionWorker"));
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

test("Backblaze Shorts with raw object keys are deleted from B2", async () => {
    b2Deletes.length = 0;
    await removeShortMedia({
        videoStorage: "backblaze",
        video: "2chat/shorts/user-1/clip.mp4",
        videoPublicId: ""
    });
    assert.deepEqual(b2Deletes, ["2chat/shorts/user-1/clip.mp4"]);
});

test("Backblaze Shorts with b2 markers are normalized before deletion", async () => {
    b2Deletes.length = 0;
    await removeShortMedia({
        videoStorage: "backblaze",
        video: "b2://2chat/shorts/user-1/clip.mp4",
        videoPublicId: ""
    });
    assert.deepEqual(b2Deletes, ["2chat/shorts/user-1/clip.mp4"]);
});

test("Short cleanup removes copied legacy avatars and B2 video objects", async () => {
    b2Deletes.length = 0;
    cloudinaryDeletes.length = 0;
    await removeShortMedia({
        avatar: "https://res.cloudinary.com/demo/image/upload/v1234567890/2chat/avatars/old-user.jpg",
        videoStorage: "backblaze",
        video: "2chat/shorts/user-1/clip.mp4"
    });
    assert.deepEqual(b2Deletes, ["2chat/shorts/user-1/clip.mp4"]);
    assert.deepEqual(cloudinaryDeletes, [{
        publicId: "2chat/avatars/old-user",
        options: { resource_type: "image", invalidate: true }
    }]);
});

test("Backblaze deletion rejects keys outside the 2Chat media namespace", async () => {
    b2Deletes.length = 0;
    await assert.rejects(
        removeB2ObjectKey("other-app/private/file.mp4"),
        /Invalid B2 media key/
    );
    await assert.rejects(
        removeB2ObjectKey("2chat/shorts/../private/file.mp4"),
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


test("migrated legacy Cloudinary media keys are deletable through the same 2chat namespace", async () => {
    b2Deletes.length = 0;
    await removeStoredMedia(
        "b2://2chat/legacy-migration/post/0123456789abcdef01234567/image-a1b2c3.jpg",
        "image"
    );
    assert.deepEqual(b2Deletes, [
        "2chat/legacy-migration/post/0123456789abcdef01234567/image-a1b2c3.jpg"
    ]);
});
