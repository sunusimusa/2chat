const test = require("node:test");
const assert = require("node:assert/strict");
const { toUserProfileResponse } = require("../utils/userProfileResponse");

const fixture = () => ({
  _id: "user-1",
  username: "sunusi",
  firstName: "Sunusi",
  lastName: "Musa",
  avatar: "avatar.png",
  bio: "Builder",
  followers: ["a"],
  following: ["b"],
  isCreator: true,
  email: "private@example.com",
  phoneNumber: "+2348000000000",
  phoneNumberVerified: true,
  dateOfBirth: "1990-01-01",
  accountType: "personal",
  password: "must-never-leak",
  resetPasswordToken: "must-never-leak",
  internalAdminFlag: true,
  createdAt: new Date()
});

test("public profile response uses an explicit allowlist and excludes private fields", () => {
  const result = toUserProfileResponse(fixture(), false, {
    verifiedBadgeActive: true
  });

  assert.equal(result.username, "sunusi");
  assert.equal(result.verifiedBadgeActive, true);
  for (const key of [
    "email", "phoneNumber", "phoneNumberVerified", "dateOfBirth",
    "accountType", "password", "resetPasswordToken", "internalAdminFlag",
    "createdAt", "_id"
  ]) {
    assert.equal(Object.hasOwn(result, key), false, key + " must not be exposed");
  }
});

test("profile owner receives approved private fields but never internal secrets", () => {
  const result = toUserProfileResponse(fixture(), true);

  assert.equal(result.email, "private@example.com");
  assert.equal(result.phoneNumber, "+2348000000000");
  assert.equal(result.phoneNumberVerified, true);
  assert.equal(result.accountType, "personal");
  assert.equal(Object.hasOwn(result, "password"), false);
  assert.equal(Object.hasOwn(result, "resetPasswordToken"), false);
  assert.equal(Object.hasOwn(result, "internalAdminFlag"), false);
});

test("profile response safely handles absent users", () => {
  assert.equal(toUserProfileResponse(null, false), null);
});
