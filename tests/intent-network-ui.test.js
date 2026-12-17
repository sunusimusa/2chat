"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "../public/js/intent-network.js"),
  "utf8"
);
const html = fs.readFileSync(
  path.join(__dirname, "../public/intent-network.html"),
  "utf8"
);
const js = fs.readFileSync(
  path.join(__dirname, "../public/js/intent-network.js"),
  "utf8"
);

test("renders outgoing pending requests with a cancel action", () => {
  assert.match(source, /r\.status==="pending"&&!incoming/);
  assert.match(source, /data-action="cancel"/);
  assert.match(source, /action==="cancel"/);
  assert.ok(source.includes('api("/requests/"+encodeURIComponent(id)+"/cancel"'));
});

test("refreshes the request list after sending a connection request", () => {
  assert.match(source, /toast\(t\("intent\.ui\.requestSent","Connection request sent\."\)\);b\.textContent=t\("intent\.ui\.sent","Sent"\);await loadRequests\(\)/);
});

test("escapes untrusted text before inserting it into HTML", () => {
  assert.match(source, /function esc\(v\)/);
  assert.match(source, /\.replace\(\/\[&<>"'\]/);
});

test("uses bearer authentication for Intent Network API calls", () => {
  assert.match(source, /Authorization:"Bearer \"\+token/);
});

test("provides an owner control to pause and resume an expert profile", () => {
  assert.match(html, /id="expertToggle"[^>]*hidden/);
  assert.match(source, /api\("\/api\/experts\/me\/status",\{method:"PATCH"/);
  assert.match(source, /nextStatus==="paused"\?t\("intent\.ui\.resume","Resume Expert Profile"\):t\("intent\.ui\.pause","Pause Expert Profile"\)/);
});

test("uses English as the page and preferred-language default", () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<option value="en" selected>English<\/option>/);
  assert.doesNotMatch(html, /Ƙirƙiri|Ka bayyana|Mutanen da za su taimaka/);
});


test("keeps expert profile and expert discovery behind the Intent Network menu", () => {
  assert.match(html, /id="expertProfileSection" hidden/);
  assert.match(html, /id="expertDiscoverySection" hidden/);
  assert.match(html, /data-intent-target="expertProfileSection" data-reveal="true"/);
  assert.match(html, /data-intent-target="expertDiscoverySection" data-reveal="true"/);
});

test("provides an accessible Intent Network drawer with Goals and section navigation", () => {
  assert.match(html, /id="intentMenuOpen"/);
  assert.match(html, /id="intentMenu" aria-label="Intent Network menu" aria-hidden="true" inert/);
  assert.match(html, /href="\/goals\.html"/);
  assert.match(html, /data-intent-target="createIntentSection"/);
  assert.match(html, /data-intent-target="myIntentCardsSection"/);
  assert.match(html, /data-intent-target="connectionRequestsSection"/);
  assert.match(js, /function openIntentMenu\(\)/);
  assert.match(js, /function closeIntentMenu\(\)/);
  assert.match(js, /e\.key==="Escape"/);
});

test("links matched members and experts to their Intent Network public profile", () => {
  assert.ok(source.includes("intent-network-profile.html?username="));
  assert.match(source, /network-member-avatar/);
  assert.ok(source.includes("m.member.avatar"));
});

test("adds a My Network entry to the Intent Network menu", () => {
  assert.ok(html.includes('href="/intent-network-profile.html"'));
  assert.match(html, /> My Network/);
});

test("provides LinkedIn-style member connection states and invitation actions", () => {
  const profile = fs.readFileSync(path.join(__dirname, "../public/js/intent-network-profile.js"), "utf8");
  assert.match(profile, /pending_sent/);
  assert.match(profile, /pending_received/);
  assert.match(profile, /connected/);
  assert.match(profile, /Connect/);
  assert.match(profile, /Remove connection/);
  assert.match(profile, /Accept invitation/);
  const profileHtml = fs.readFileSync(path.join(__dirname, "../public/intent-network-profile.html"), "utf8");
  assert.match(profileHtml, /Connections/);
});


test("shows the other member profile photo in every connection request", () => {
  assert.match(source, /const incoming=Boolean\(r\.isIncoming\),member=incoming\?r\.requester:r\.recipient/);
  assert.match(source, /safeAvatarUrl\(member\?\.avatar\)/);
  assert.match(source, /class="request-avatar"/);
  assert.match(source, /onerror="this\.onerror=null;this\.src=/);
  assert.match(source, /function safeAvatarUrl\(value\)/);
});

test("provides owner editing controls and optional region, availability and expiry fields", () => {
  assert.match(html, /id="intentRegion"/);
  assert.match(html, /id="intentAvailability"/);
  assert.match(html, /id="intentExpiry"/);
  assert.match(html, /id="cancelIntentEdit"[^>]*hidden/);
  assert.match(source, /data-action="edit"/);
  assert.match(source, /function startIntentEdit\(id\)/);
  assert.match(source, /method:editingId\?"PATCH":"POST"/);
  assert.match(source, /function resetIntentEditor\(\)/);
});

test("offers a private Goal-to-Intent draft without auto-publishing the Goal", () => {
  const goals = require("node:fs").readFileSync(require("node:path").join(__dirname, "../public/js/goals.js"), "utf8");
  assert.match(goals, /data-action="intent-draft"/);
  assert.match(goals, /intent-network\.html\?goalId=/);
  assert.match(js, /async function prefillFromPrivateGoal\(\)/);
  assert.match(js, /api\("\/api\/goals"\)/);
  assert.match(js, /\$\("visibility"\)\.value="private"/);
  assert.match(html, /id="goalDraftNotice" hidden/);
});

test("opens the existing 2Chat conversation after a professional connection is accepted", () => {
  const profile = fs.readFileSync(path.join(__dirname, "../public/js/intent-network-profile.js"), "utf8");
  assert.match(profile, /status==="connected"\)return .*chat\.html\?user=/);
  assert.match(profile, /encodeURIComponent\(m\.username\|\|""\)/);
});


test("verified expert badge is rendered beside the member name only for verified profiles", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const source = fs.readFileSync(path.join(__dirname, "../public/js/intent-network.js"), "utf8");
  assert.ok(source.includes("expert-verified-badge"));
  assert.match(source, /intent\.ui\.verified/);
  assert.doesNotMatch(source, /verificationStatus==="verified"\?"Verified":"Unverified"/);
});

test("expert pricing UI exposes only NGN while checkout supports NGN only", () => {
  assert.match(html, /<select id="expertCurrency"><option value="NGN" selected>/);
  assert.doesNotMatch(html, /<option value="(?:USD|GBP|EUR)">/);
  const booking = fs.readFileSync(path.join(__dirname, "../controllers/expertBookingController.js"), "utf8");
  assert.match(booking, /profile\.priceCurrency !== "NGN" && mode === "paid"/);
});

test("Intent Network dynamically rendered UI uses shared translations and refreshes on language changes", () => {
  const profile = fs.readFileSync(path.join(__dirname, "../public/js/intent-network-profile.js"), "utf8");
  assert.match(source, /window\.TwoChatI18n\?\.t\(key,fallback\)/);
  assert.match(profile, /window\.TwoChatI18n\?\.t\(key,fallback\)/);
  assert.match(source, /2chat:languagechange/);
  assert.match(profile, /2chat:languagechange/);
  for (const key of ["intent.ui.noCards", "intent.ui.findingMatches", "intent.ui.noRequests", "intent.ui.noExperts", "intent.ui.noBookings", "intent.ui.bookingSent", "intent.ui.verifyPending"]) {
    assert.ok(source.includes(key), "Missing dynamic translation binding: " + key);
  }
  for (const key of ["intent.ui.connect", "intent.ui.acceptInvitation", "intent.ui.invitationReceived", "intent.ui.noConnections"]) {
    assert.ok(profile.includes(key), "Missing member profile translation binding: " + key);
  }
});

test("every supported language contains the dynamic Intent Network translation keys", () => {
  const root = path.join(__dirname, "../public/i18n");
  const languages = ["en", "ha", "fr", "es", "ar"];
  const required = [
    "intent.ui.noCards", "intent.ui.noMatches", "intent.ui.noRequests", "intent.ui.noExperts",
    "intent.ui.noBookings", "intent.ui.bookingSent", "intent.ui.verifyPending", "intent.ui.acceptInvitation",
    "intent.ui.invitationReceived", "intent.ui.noConnections", "intent.ui.payment_pending", "intent.ui.refund_requested"
  ];
  for (const language of languages) {
    const dictionary = JSON.parse(fs.readFileSync(path.join(root, language + ".json"), "utf8"));
    for (const key of required) assert.equal(typeof dictionary[key], "string", language + " missing " + key);
    for (const key of required) assert.ok(dictionary[key].trim(), language + " has empty " + key);
  }
});

test("Intent Network member profile page marks connection labels for live translation", () => {
  const profileHtml = fs.readFileSync(path.join(__dirname, "../public/intent-network-profile.html"), "utf8");
  assert.match(profileHtml, /data-i18n="intent\.connections"/);
  assert.match(profileHtml, /data-i18n="intent\.invitations"/);
});
