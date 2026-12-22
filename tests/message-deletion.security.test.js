const test = require("node:test");
const assert = require("node:assert/strict");

const Message = require("../models/Message");
const controller = require("../controllers/messageController");

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

test("deleteMessage atomically hides a message only for the authenticated participant", async () => {
  const originalUpdate = Message.findOneAndUpdate;
  const originalFind = Message.findById;
  let updateArgs;
  Message.findOneAndUpdate = async (...args) => {
    updateArgs = args;
    return { _id: "507f1f77bcf86cd799439011" };
  };

  try {
    const res = responseRecorder();
    await controller.deleteMessage({
      user: { username: "alice" },
      params: { id: "507f1f77bcf86cd799439011" }
    }, res);

    assert.deepEqual(updateArgs, [
      {
        _id: "507f1f77bcf86cd799439011",
        $or: [{ sender: "alice" }, { receiver: "alice" }],
        deletedForMe: { $ne: "alice" }
      },
      { $addToSet: { deletedForMe: "alice" } },
      { new: true }
    ]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
  } finally {
    Message.findOneAndUpdate = originalUpdate;
    Message.findById = originalFind;
  }
});

test("deleteMessage rejects a non-participant and does not update the message", async () => {
  const originalUpdate = Message.findOneAndUpdate;
  const originalFind = Message.findById;
  let updateFilter;
  Message.findOneAndUpdate = async (filter) => { updateFilter = filter; return null; };
  Message.findById = async () => ({ sender: "alice", receiver: "bob" });

  try {
    const res = responseRecorder();
    await controller.deleteMessage({
      user: { username: "mallory" },
      params: { id: "507f1f77bcf86cd799439011" }
    }, res);

    assert.deepEqual(updateFilter.$or, [
      { sender: "mallory" },
      { receiver: "mallory" }
    ]);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
  } finally {
    Message.findOneAndUpdate = originalUpdate;
    Message.findById = originalFind;
  }
});

test("deleteForEveryone atomically restricts deletion to the sender and clears message content", async () => {
  const originalUpdate = Message.findOneAndUpdate;
  const originalFind = Message.findById;
  let updateArgs;
  Message.findOneAndUpdate = async (...args) => {
    updateArgs = args;
    return { _id: "507f1f77bcf86cd799439011" };
  };

  try {
    const res = responseRecorder();
    await controller.deleteForEveryone({
      user: { username: "alice" },
      params: { id: "507f1f77bcf86cd799439011" }
    }, res);

    assert.deepEqual(updateArgs[0], {
      _id: "507f1f77bcf86cd799439011",
      sender: "alice",
      deletedForEveryone: { $ne: true }
    });
    assert.deepEqual(updateArgs[1].$set, {
      deletedForEveryone: true,
      deletedBy: "alice",
      text: "",
      image: "",
      images: [],
      voice: "",
      file: "",
      fileName: "",
      fileSize: 0,
      replyTo: null,
      replyText: "",
      replyImage: "",
      replyVoice: "",
      replyUser: "",
      replyType: "",
      replyStatusId: null,
      reactions: []
    });
    assert.deepEqual(updateArgs[2], { new: true });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
  } finally {
    Message.findOneAndUpdate = originalUpdate;
    Message.findById = originalFind;
  }
});

test("deleteForEveryone rejects a message owned by another sender", async () => {
  const originalUpdate = Message.findOneAndUpdate;
  const originalFind = Message.findById;
  Message.findOneAndUpdate = async () => null;
  Message.findById = async () => ({
    sender: "bob",
    receiver: "alice",
    deletedForEveryone: false
  });

  try {
    const res = responseRecorder();
    await controller.deleteForEveryone({
      user: { username: "alice" },
      params: { id: "507f1f77bcf86cd799439011" }
    }, res);

    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, {
      success: false,
      message: "Permission denied."
    });
  } finally {
    Message.findOneAndUpdate = originalUpdate;
    Message.findById = originalFind;
  }
});

test("message deletion endpoints reject malformed IDs before database access", async () => {
  const originalUpdate = Message.findOneAndUpdate;
  const originalFind = Message.findById;
  let queried = false;
  Message.findOneAndUpdate = async () => { queried = true; return null; };
  Message.findById = async () => { queried = true; return null; };

  try {
    const deleteRes = responseRecorder();
    await controller.deleteMessage({
      user: { username: "alice" },
      params: { id: "not-an-object-id" }
    }, deleteRes);

    const everyoneRes = responseRecorder();
    await controller.deleteForEveryone({
      user: { username: "alice" },
      params: { id: "not-an-object-id" }
    }, everyoneRes);

    assert.equal(deleteRes.statusCode, 400);
    assert.equal(everyoneRes.statusCode, 400);
    assert.equal(queried, false);
  } finally {
    Message.findOneAndUpdate = originalUpdate;
    Message.findById = originalFind;
  }
});
