"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const controller = fs.readFileSync(path.join(__dirname, "../controllers/authController.js"), "utf8");
const registerPage = fs.readFileSync(path.join(__dirname, "../public/register.html"), "utf8");
const loginPage = fs.readFileSync(path.join(__dirname, "../public/login.html"), "utf8");

test("email OTP registration is optional unless the rollout flag is explicitly enabled", () => {
  assert.match(controller, /process\.env\.EMAIL_OTP_REQUIRED_ON_REGISTER\s*===\s*"true"/);
  assert.match(controller, /if \(EMAIL_OTP_REQUIRED_ON_REGISTER\)\s*\{[\s\S]*?await sendEmailOtp\(user\)/);
  assert.match(controller, /requiresEmailVerification:\s*true/);
});

test("future mandatory OTP mode blocks login sessions for unverified email accounts", () => {
  assert.match(controller, /EMAIL_OTP_REQUIRED_ON_REGISTER\s*&&\s*!user\.emailVerified/);
  assert.match(controller, /requiresEmailVerification:\s*true/);
});

test("registration page supports OTP-required response but signs in directly by default", () => {
  assert.match(registerPage, /if \(data\.requiresEmailVerification === true\)/);
  assert.match(registerPage, /localStorage\.setItem\("token", data\.token\)/);
  assert.match(registerPage, /location\.href = "\/welcome-bonus\.html"/);
});

test("OTP verification awards welcome coins through the idempotent service", () => {
  assert.match(controller, /awardWelcomeCoins\(user\._id\)/);
});

test("login page exposes OTP verification and resend controls for future mandatory mode", () => {
  assert.match(loginPage, /loginOtpSection/);
  assert.match(loginPage, /verifyLoginEmailOtp/);
  assert.match(loginPage, /resendLoginEmailOtp/);
  assert.match(loginPage, /data\.requiresEmailVerification === true/);
});
