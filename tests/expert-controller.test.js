"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ExpertProfile = require("../models/ExpertProfile");
const controller = require("../controllers/expertController");

function response() {
  return {
    statusCode: 200, body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
async function withStub(target, name, implementation, run) {
  const original = target[name];
  target[name] = implementation;
  try { await run(); }
  finally { if (original === undefined) delete target[name]; else target[name] = original; }
}

test("ExpertProfile has unique user ownership and server-controlled unverified default", () => {
  const schema = ExpertProfile.schema;
  assert.equal(schema.path("user").options.unique, true);
  assert.equal(schema.path("verificationStatus").defaultValue, "unverified");
  assert.deepEqual(schema.path("serviceMode").enumValues, ["free", "paid", "both"]);
  assert.deepEqual(schema.path("status").enumValues, ["active", "paused"]);
});

test("expert profile rejects paid-only listing without a valid price", async () => {
  let writeCalled = false;
  await withStub(ExpertProfile, "findOneAndUpdate", async () => { writeCalled = true; }, async () => {
    const res = response();
    await controller.createOrUpdateProfile({
      user: { _id: "member-1" },
      body: {
        title: "Web Developer", category: "technology", skills: ["JavaScript"],
        description: "I teach practical web development to new learners.",
        experienceLevel: "professional", serviceMode: "paid", languages: ["en"]
      }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(writeCalled, false);
  });
});

test("expert profile validates required fields before database writes", async () => {
  let writeCalled = false;
  await withStub(ExpertProfile, "findOneAndUpdate", async () => { writeCalled = true; }, async () => {
    const res = response();
    await controller.createOrUpdateProfile({
      user: { _id: "member-1" },
      body: { title: "X", category: "unknown", skills: [], description: "short", experienceLevel: "expert", serviceMode: "both" }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(writeCalled, false);
  });
});

test("valid both free-and-paid expert profile is saved without allowing client verification claims", async () => {
  let filter;
  let update;
  await withStub(ExpertProfile, "findOneAndUpdate", async (query, changes) => {
    filter = query; update = changes;
    return { _id: "profile-1", ...changes.$set, verificationStatus: changes.$setOnInsert.verificationStatus };
  }, async () => {
    const res = response();
    await controller.createOrUpdateProfile({
      user: { _id: "member-1" },
      body: {
        title: "Web Development Mentor", category: "technology",
        skills: ["JavaScript", "Node.js"],
        description: "I help beginners build and understand practical web applications.",
        experienceLevel: "professional", experienceYears: 5,
        teachingLevels: ["beginner", "intermediate"], languages: ["en", "ha"],
        serviceMode: "both", priceAmount: 5000, priceCurrency: "NGN",
        verificationStatus: "verified", status: "suspended"
      }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(String(filter.user), "member-1");
    assert.equal(update.$set.serviceMode, "both");
    assert.equal(update.$set.priceAmount, 5000);
    assert.equal(update.$setOnInsert.verificationStatus, "unverified");
    assert.equal(Object.hasOwn(update.$set, "status"), false);
    assert.equal(res.body.profile.verificationStatus, "unverified");
  });
});

test("expert status endpoint accepts only active or paused", async () => {
  let writeCalled = false;
  await withStub(ExpertProfile, "findOneAndUpdate", async () => { writeCalled = true; }, async () => {
    const res = response();
    await controller.updateStatus({ user: { _id: "member-1" }, body: { status: "verified" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(writeCalled, false);
  });
});
