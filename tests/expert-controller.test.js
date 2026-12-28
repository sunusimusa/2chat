"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ExpertProfile = require("../models/ExpertProfile");
const User = require("../models/User");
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
  assert.deepEqual(schema.path("priceCurrency").enumValues, ["NGN"]);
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
    return { _id: "profile-1", ...changes.$set, verificationStatus: changes.$set.verificationStatus || changes.$setOnInsert.verificationStatus };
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
    assert.equal(Object.hasOwn(update.$set, "verificationStatus"), false);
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


test("pause and resume only updates the authenticated member's own profile", async () => {
  const calls = [];
  await withStub(ExpertProfile, "findOneAndUpdate", async (filter, update) => {
    calls.push({ filter, update });
    return { _id: "profile-1", user: filter.user, status: update.$set.status };
  }, async () => {
    const paused = response();
    await controller.updateStatus({ user: { _id: "member-1" }, body: { status: "paused" } }, paused);
    assert.equal(paused.statusCode, 200);
    assert.equal(paused.body.profile.status, "paused");
    const resumed = response();
    await controller.updateStatus({ user: { _id: "member-2" }, body: { status: "active" } }, resumed);
    assert.equal(resumed.statusCode, 200);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls.map(call => String(call.filter.user)), ["member-1", "member-2"]);
    assert.deepEqual(calls.map(call => call.update.$set.status), ["paused", "active"]);
  });
});

test("pause endpoint returns not found when the authenticated member owns no profile", async () => {
  await withStub(ExpertProfile, "findOneAndUpdate", async () => null, async () => {
    const res = response();
    await controller.updateStatus({ user: { _id: "member-1" }, body: { status: "paused" } }, res);
    assert.equal(res.statusCode, 404);
  });
});

test("public expert profile response contains only approved public member fields", async () => {
  const profileId = "507f1f77bcf86cd799439011";
  const profile = {
    _id: profileId, user: "507f191e810c19729de860ea", status: "active",
    title: "Web Development Mentor", category: "technology",
    skills: ["JavaScript"], description: "I teach practical web development to beginners.",
    experienceLevel: "professional", experienceYears: 5, languages: ["en"],
    teachingLevels: ["beginner"], serviceMode: "free", priceAmount: null,
    priceCurrency: "NGN", availability: "flexible", verificationStatus: "unverified",
    updatedAt: new Date("2026-01-01T00:00:00Z"), privateAdminNote: "must never leak"
  };
  const user = {
    _id: profile.user, username: "mentor", avatar: "/avatar.png", bio: "Web developer",
    email: "private@example.com", role: "admin", isSuspended: false
  };
  await withStub(ExpertProfile, "findOne", () => ({ lean: async () => profile }), async () => {
    await withStub(User, "findOne", () => ({
      select() { return this; }, lean: async () => user
    }), async () => {
      const res = response();
      await controller.getExpertProfile({ params: { expertId: profileId }, user: { _id: "viewer-id", blockedUsers: [] } }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.expert.member.username, "mentor");
      assert.deepEqual(Object.keys(res.body.expert.member).sort(), ["avatar", "bio", "username"]);
      assert.equal(Object.hasOwn(res.body.expert, "privateAdminNote"), false);
      assert.equal(Object.hasOwn(res.body.expert, "user"), false);
    });
  });
});

test("public expert profile is hidden when the member is suspended", async () => {
  const profileId = "507f1f77bcf86cd799439011";
  const profile = { _id: profileId, user: "507f191e810c19729de860ea", status: "active" };
  await withStub(ExpertProfile, "findOne", () => ({ lean: async () => profile }), async () => {
    await withStub(User, "findOne", () => ({
      select() { return this; }, lean: async () => null
    }), async () => {
      const res = response();
      await controller.getExpertProfile({ params: { expertId: profileId }, user: { _id: "viewer-id", blockedUsers: [] } }, res);
      assert.equal(res.statusCode, 404);
    });
  });
});

test("invalid expert profile identifiers are rejected before database reads", async () => {
  let readCalled = false;
  await withStub(ExpertProfile, "findOne", () => { readCalled = true; }, async () => {
    const res = response();
    await controller.getExpertProfile({ params: { expertId: "not-an-object-id" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(readCalled, false);
  });
});


test("expert discovery validates teaching and experience filters before database reads", async () => {
  let readCalled = false;
  await withStub(ExpertProfile, "find", () => { readCalled = true; }, async () => {
    const invalidTeaching = response();
    await controller.discoverExperts({ query: { teachingLevel: "guru" } }, invalidTeaching);
    assert.equal(invalidTeaching.statusCode, 400);
    const invalidExperience = response();
    await controller.discoverExperts({ query: { experienceLevel: "guru" } }, invalidExperience);
    assert.equal(invalidExperience.statusCode, 400);
    assert.equal(readCalled, false);
  });
});

test("expert discovery filters by skill, language, teaching level and ranks exact skill matches first", async () => {
  const profiles = [
    { _id: "p-related", user: "u-related", title: "JavaScript Mentor", category: "technology",
      skills: ["Node.js Development"], description: "I teach JavaScript to new developers.",
      experienceLevel: "professional", experienceYears: 8, languages: ["ha"],
      teachingLevels: ["beginner"], serviceMode: "free", verificationStatus: "unverified" },
    { _id: "p-exact", user: "u-exact", title: "Node.js Developer", category: "technology",
      skills: ["Node.js"], description: "I teach Node.js and practical backend development.",
      experienceLevel: "advanced", experienceYears: 4, languages: ["en", "ha"],
      teachingLevels: ["beginner", "intermediate"], serviceMode: "both", verificationStatus: "unverified" }
  ];
  let queryFilter;
  await withStub(ExpertProfile, "find", filter => {
    queryFilter = filter;
    return { sort() { return this; }, limit() { return this; }, lean: async () => profiles };
  }, async () => {
    await withStub(User, "find", () => ({
      select() { return this; },
      lean: async () => [
        { _id: "u-related", username: "related", avatar: "/a.png" },
        { _id: "u-exact", username: "exact", avatar: "/b.png" }
      ]
    }), async () => {
      const res = response();
      await controller.discoverExperts({
        query: { skill: "Node.js", language: "ha", teachingLevel: "beginner", experienceLevel: "advanced" },
        user: { _id: "viewer-id", blockedUsers: [] }
      }, res);
      assert.deepEqual(queryFilter.languages, "ha");
      assert.deepEqual(queryFilter.teachingLevels, "beginner");
      assert.equal(queryFilter.experienceLevel, "advanced");
      assert.equal(queryFilter.skills.$options, "i");
      assert.equal(queryFilter.skills.$regex, "Node\\.js");
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.experts[0].member.username, "exact");
      assert.equal(res.body.experts[0].matchReason, "Exact skill match");
      assert.equal(res.body.experts[1].matchReason, "Related skill match");
    });
  });
});


test("expert discovery excludes members blocked by either side", async () => {
  const profiles = [
    { _id: "p-a", user: "u-a", skills: ["Design"], experienceYears: 2 },
    { _id: "p-b", user: "u-b", skills: ["Design"], experienceYears: 3 }
  ];
  let userFilter;
  await withStub(ExpertProfile, "find", () => ({
    sort() { return this; }, limit() { return this; }, lean: async () => profiles
  }), async () => {
    await withStub(User, "find", filter => {
      userFilter = filter;
      return {
        select() { return this; },
        lean: async () => [
          { _id: "u-a", username: "blocked-by-me", blockedUsers: [] },
          { _id: "u-b", username: "blocked-me", blockedUsers: ["viewer-id"] }
        ]
      };
    }, async () => {
      const res = response();
      await controller.discoverExperts({
        user: { _id: "viewer-id", blockedUsers: ["u-a"] },
        query: {}
      }, res);
      assert.deepEqual(userFilter.blockedUsers.$nin, ["viewer-id"]);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body.experts, []);
    });
  });
});

test("public expert profiles are hidden when either member has blocked the other", async () => {
  const profileId = "507f1f77bcf86cd799439011";
  const profile = { _id: profileId, user: "expert-id", status: "active" };
  await withStub(ExpertProfile, "findOne", () => ({ lean: async () => profile }), async () => {
    await withStub(User, "findOne", () => ({
      select() { return this; },
      lean: async () => ({ _id: "expert-id", username: "expert", blockedUsers: ["viewer-id"] })
    }), async () => {
      const res = response();
      await controller.getExpertProfile({
        params: { expertId: profileId },
        user: { _id: "viewer-id", blockedUsers: [] }
      }, res);
      assert.equal(res.statusCode, 404);
      assert.equal(res.body.message, "Expert profile not found.");
    });
  });
});

test("expert verification routes require member auth and admin role", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const memberRoutes = fs.readFileSync(path.join(__dirname, "../routes/expertRoutes.js"), "utf8");
  const adminRoutes = fs.readFileSync(path.join(__dirname, "../routes/adminCenterRoutes.js"), "utf8");
  assert.match(memberRoutes, /router\.use\(protect\)/);
  assert.match(memberRoutes, /\/me\/verification-request/);
  assert.match(adminRoutes, /router\.use\(protect, adminAuth\)/);
  assert.match(adminRoutes, /\/expert-verification/);
});


test("Expert Verification rejects a link without uploaded certificate documents", async () => {
  let profileRead = false;
  await withStub(ExpertProfile, "findOne", async () => { profileRead = true; }, async () => {
    const res = response();
    await controller.submitVerificationRequest({ user: { _id: "member-1" }, body: {
      fullName: "Test Expert", credentials: "I have more than thirty characters describing my professional qualifications.",
      evidenceUrl: "https://example.com/certificate", documents: []
    } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Upload at least one/);
    assert.equal(profileRead, false);
  });
});

test("Expert Verification rejects a forged PDF data URL before Cloudinary upload", async () => {
  const cloudinary = require("../config/cloudinary");
  let uploadCalled = false;
  await withStub(ExpertProfile, "findOne", async () => ({
    verificationStatus: "unverified", save: async () => {}
  }), async () => {
    await withStub(cloudinary.uploader, "upload", async () => { uploadCalled = true; }, async () => {
      const res = response();
      await controller.submitVerificationRequest({ user: { _id: "member-1" }, body: {
        fullName: "Test Expert", credentials: "I have more than thirty characters describing my professional qualifications.",
        documents: [{ name: "fake.pdf", data: "data:application/pdf;base64,SGVsbG8=" }]
      } }, res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /file contents do not match/);
      assert.equal(uploadCalled, false);
    });
  });
});


test("admin cannot approve an Expert Verification request without uploaded evidence documents", async () => {
  let filter;
  await withStub(ExpertProfile, "findOneAndUpdate", async query => { filter = query; return null; }, async () => {
    const res = response();
    await controller.reviewVerificationRequest({ params: { id: "507f1f77bcf86cd799439011" },
      body: { status: "verified", reviewNote: "Reviewed" }, admin: { _id: "admin-1" } }, res);
    assert.equal(res.statusCode, 409);
    assert.deepEqual(filter["verificationRequest.evidenceDocuments.0"], { $exists: true });
  });
});


test("Expert Verification accepts a genuine PDF upload into private Backblaze B2 storage", async () => {
  let saved = false;
  const profile = { verificationStatus: "unverified", save: async function() { saved = true; } };
  const pdf = Buffer.from("%PDF-1.4\\n%EOF", "utf8").toString("base64");
  const originalFetch = global.fetch;
  process.env.B2_ENDPOINT = "https://s3.us-east-005.backblazeb2.com";
  process.env.B2_REGION = "us-east-005";
  process.env.B2_BUCKET_NAME = "2chat-media-upload";
  process.env.B2_KEY_ID = "test-key-id";
  process.env.B2_APPLICATION_KEY = "test-application-key";
  global.fetch = async () => new Response("", { status: 200 });
  try {
    await withStub(ExpertProfile, "findOne", async () => profile, async () => {
      const res = response();
      await controller.submitVerificationRequest({ user: { _id: "member-1" }, body: {
        fullName: "Test Expert",
        credentials: "I have more than thirty characters describing my professional qualifications.",
        documents: [{ name: "certificate.pdf", data: "data:application/pdf;base64," + pdf }]
      } }, res);
      assert.equal(res.statusCode, 201);
      assert.equal(saved, true);
      assert.equal(profile.verificationRequest.evidenceDocuments.length, 1);
      const document = profile.verificationRequest.evidenceDocuments[0];
      assert.equal(document.format, "pdf");
      assert.ok(document.storageKey.startsWith("2chat/expert-verification/member-1/"));
      assert.ok(document.secureUrl.startsWith("b2://"));
      assert.equal(document.publicId, "");
    });
  } finally {
    global.fetch = originalFetch;
  }
});


test("admin evidence access issues a five-minute signed B2 download URL", async () => {
  const profileId = "507f1f77bcf86cd799439011";
  await withStub(ExpertProfile, "findOne", () => ({
    select: async () => ({ verificationRequest: { evidenceDocuments: [
      { storageKey: "2chat/expert-verification/member-1/certificate.pdf", format: "pdf" }
    ] } })
  }), async () => {
    const before = Math.floor(Date.now() / 1000);
    const res = response();
    await controller.getVerificationDocument({ params: { id: profileId, index: "0" } }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.url.startsWith("https://s3.us-east-005.backblazeb2.com/"));
    assert.ok(res.body.url.includes("X-Amz-Expires=300"));
    assert.ok(before > 0);
  });
});


test("legacy authenticated Cloudinary verification documents remain readable", async () => {
  const cloudinary = require("../config/cloudinary");
  const profileId = "507f1f77bcf86cd799439011";
  let signedOptions;
  await withStub(ExpertProfile, "findOne", () => ({
    select: async () => ({ verificationRequest: { evidenceDocuments: [
      { publicId: "private/certificate", format: "pdf" }
    ] } })
  }), async () => {
    await withStub(cloudinary.utils, "private_download_url", (publicId, format, options) => {
      assert.equal(publicId, "private/certificate");
      assert.equal(format, "pdf");
      signedOptions = options;
      return "https://res.cloudinary.com/example/private-download";
    }, async () => {
      const res = response();
      await controller.getVerificationDocument({ params: { id: profileId, index: "0" } }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.url, "https://res.cloudinary.com/example/private-download");
      assert.equal(signedOptions.type, "authenticated");
      assert.equal(signedOptions.resource_type, "raw");
    });
  });
});


test("admin evidence access rejects invalid document indexes before database reads", async () => {
  let readCalled = false;
  await withStub(ExpertProfile, "findOne", () => { readCalled = true; }, async () => {
    const res = response();
    await controller.getVerificationDocument({ params: {
      id: "507f1f77bcf86cd799439011", index: "5"
    } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(readCalled, false);
  });
});

test("expert profile rejects currencies not supported by the current Paystack booking checkout", async () => {
  for (const currency of ["USD", "GBP", "EUR"]) {
    let writeCalled = false;
    await withStub(ExpertProfile, "findOneAndUpdate", async () => { writeCalled = true; }, async () => {
      const res = response();
      await controller.createOrUpdateProfile({
        user: { _id: "member-currency" },
        body: {
          title: "Web Development Mentor", category: "technology", skills: ["JavaScript"],
          description: "I teach practical web development to new learners.",
          experienceLevel: "professional", serviceMode: "paid", languages: ["en"],
          priceAmount: 5000, priceCurrency: currency
        }
      }, res);
      assert.equal(res.statusCode, 400, currency + " must be rejected until checkout supports it");
      assert.equal(writeCalled, false);
    });
  }
});

test("expert profile keeps NGN as the only selectable and accepted paid-booking currency", async () => {
  let update;
  await withStub(ExpertProfile, "findOneAndUpdate", async (filter, changes) => {
    update = changes;
    return { _id: "profile-ngn", ...changes.$set, verificationStatus: "unverified" };
  }, async () => {
    const res = response();
    await controller.createOrUpdateProfile({
      user: { _id: "member-ngn" },
      body: {
        title: "Web Development Mentor", category: "technology", skills: ["JavaScript"],
        description: "I teach practical web development to new learners.",
        experienceLevel: "professional", serviceMode: "paid", languages: ["en"],
        priceAmount: 5000, priceCurrency: "NGN"
      }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(update.$set.priceCurrency, "NGN");
  });
});


test("expert verification uploads use private B2 object keys and retain legacy Cloudinary review compatibility", () => {
  const fs = require("node:fs");
  const controllerSource = fs.readFileSync(require("node:path").join(__dirname, "../controllers/expertController.js"), "utf8");
  const schemaSource = fs.readFileSync(require("node:path").join(__dirname, "../models/ExpertProfile.js"), "utf8");
  assert.ok(controllerSource.includes('makeB2ObjectKey("2chat/expert-verification/"'));
  assert.ok(controllerSource.includes("uploadBufferToB2(buffer, mime, key)"));
  assert.ok(controllerSource.includes("createB2SignedDownloadUrl(doc.storageKey, 300)"));
  assert.ok(controllerSource.includes("cloudinary.utils.private_download_url"));
  assert.ok(schemaSource.includes('storageKey: { type: String, default: ""'));
});
