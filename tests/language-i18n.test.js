"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "public", "i18n");
const languages = ["en", "ha", "fr", "es", "ar"];

test("all supported interface languages have valid, matching translation keys", () => {
  const dictionaries = Object.fromEntries(languages.map(language => {
    const file = path.join(root, language + ".json");
    assert.ok(fs.existsSync(file), "Missing dictionary: " + language);
    return [language, JSON.parse(fs.readFileSync(file, "utf8"))];
  }));
  const englishKeys = Object.keys(dictionaries.en).sort();
  for (const language of languages) {
    assert.deepEqual(
      Object.keys(dictionaries[language]).sort(),
      englishKeys,
      "Translation keys must match English for " + language
    );
    for (const key of englishKeys) {
      assert.equal(typeof dictionaries[language][key], "string", language + ": " + key);
      assert.ok(dictionaries[language][key].trim(), "Empty translation: " + language + ": " + key);
    }
  }
});

test("English is the fallback and Arabic is a supported RTL language", () => {
  const manager = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-manager.js"), "utf8");
  assert.match(manager, /const SUPPORTED = \["en", "ha", "fr", "es", "ar"\]/);
  assert.match(manager, /normalized === "ar" \? "rtl" : "ltr"/);
  assert.match(manager, /return setLanguage\("en"/);
});

test("language preference is account-backed and exposed only through protected user routes", () => {
  const model = fs.readFileSync(path.join(__dirname, "..", "models", "User.js"), "utf8");
  const routes = fs.readFileSync(path.join(__dirname, "..", "routes", "userRoutes.js"), "utf8");
  const controller = fs.readFileSync(path.join(__dirname, "..", "controllers", "userController.js"), "utf8");
  assert.match(model, /preferredLanguage[\s\S]{0,180}enum: \["en", "ha", "fr", "es", "ar"\]/);
  assert.match(routes, /router\.get\("\/language", protect, getInterfaceLanguage\)/);
  assert.match(routes, /router\.put\("\/language", protect, updateInterfaceLanguage\)/);
  assert.match(controller, /SUPPORTED_INTERFACE_LANGUAGES/);
  assert.match(controller, /User\.findByIdAndUpdate/);
});

test("shared language manager is loaded by primary 2Chat screens", () => {
  const publicDir = path.join(__dirname, "..", "public");
  for (const page of ["home.html", "profile.html", "chat.html", "shorts.html", "intent-network.html", "goals.html", "wallet.html", "search.html", "trending.html", "notification-settings.html", "login.html", "register.html"]) {
    const html = fs.readFileSync(path.join(publicDir, page), "utf8");
    assert.match(html, /\/js\/language-manager\.js/, page + " must load language manager");
  }
});


test("language manager persists the account preference before updating the UI", () => {
  const manager = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-manager.js"), "utf8");
  const persistAt = manager.indexOf('if (settings.persist === true && authToken)');
  const updateUiAt = manager.indexOf("currentLanguage = normalized;", persistAt);
  assert.ok(persistAt >= 0);
  assert.ok(updateUiAt > persistAt, "visible language state must update only after successful account persistence");
  assert.match(manager, /if \(!response\.ok \|\| !result\.success\)\s*\{\s*throw new Error/);
});

test("language initialization retries after a transient failure", () => {
  const manager = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-manager.js"), "utf8");
  assert.match(manager, /let initializationPromise = null/);
  assert.match(manager, /initialized = false;[\s\S]*?throw error/);
  assert.match(manager, /initializationPromise = null;/);
});

test("language settings delegates account persistence to the shared language manager once", () => {
  const settings = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-settings.js"), "utf8");
  assert.match(settings, /setLanguage\(language, \{ persist: true \}\)/);
  assert.doesNotMatch(settings, /fetch\("\/api\/users\/language"/);
});

test("profile screen labels are wired to the shared live translation manager", () => {
  const profile = fs.readFileSync(path.join(__dirname, "..", "public", "profile.html"), "utf8");
  for (const key of ["profile.personalTools", "profile.savedVideos", "profile.wallet", "profile.verifiedBadge", "profile.notifications", "profile.blockedUsers", "profile.monetization", "profile.giftsReceived", "profile.creatorStudio", "profile.accountSecurity", "profile.deleteAccount", "profile.myPosts", "profile.myVideos", "nav.shorts", "nav.trending", "nav.saved"]) {
    assert.ok(profile.includes('data-i18n="' + key + '"'), "Missing profile translation binding: " + key);
  }
});

test("language manager refreshes account language when returning to a cached page", () => {
  const manager = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-manager.js"), "utf8");
  assert.match(manager, /window\.addEventListener\("pageshow"/);
  assert.match(manager, /if \(event\.persisted\)/);
  assert.match(manager, /refreshFromAccount\(\)/);
  assert.match(manager, /refresh: refreshFromAccount/);
});

test("core app screens use the shared language manager and have translated labels", () => {
  const publicDir = path.join(__dirname, "..", "public");
  const pages = ["home.html", "chat.html", "shorts.html", "trending.html", "wallet.html", "notification-settings.html", "search.html", "login.html", "register.html", "following.html", "saved-shorts.html", "blocked-users.html", "verified-badge.html", "goals.html", "intent-network.html", "profile.html", "language-settings.html", "messenger.html", "groups.html", "friends.html", "friend-requests.html", "pages/discover.html", "pages/manage.html", "status.html", "account-security.html", "account-deletion.html", "call-history.html", "post.html", "earn.html", "child-safety.html", "create-group.html", "delete-account.html", "forgot-password.html", "gift-history.html", "gifts-received.html", "gifts.html", "intent-network-profile.html", "pages/view.html", "users.html", "withdrawals.html", "group-admins.html", "group-info.html", "group-settings.html", "group-chat.html", "upload-short.html", "status-view.html"];
  const dictionaries = Object.fromEntries(languages.map(language => [
    language,
    JSON.parse(fs.readFileSync(path.join(root, language + ".json"), "utf8"))
  ]));
  for (const page of pages) {
    const html = fs.readFileSync(path.join(publicDir, page), "utf8");
    assert.match(html, /\/js\/language-manager\.js/, page + " must load language manager");
    const keys = [...html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)].map(match => match[1]);
    for (const key of keys) {
      for (const language of languages) {
        assert.ok(Object.prototype.hasOwnProperty.call(dictionaries[language], key), page + ": missing " + key + " in " + language);
      }
    }
  }
});

test("language manager reapplies translations after asynchronous DOM updates", () => {
  const manager = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-manager.js"), "utf8");
  assert.match(manager, /applyTranslations\(record\.target\)/);
  assert.match(manager, /if \(element\.textContent !== value\) element\.textContent = value/);
});


test("Home page has readable fallback labels for navigation and hero content", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "home.html"), "utf8");
  assert.ok(html.includes('<span data-i18n="common.home">Home</span>'));
  assert.ok(html.includes('<span data-i18n="nav.shorts">Shorts</span>'));
  assert.ok(html.includes('<span data-i18n="nav.chats">Chats</span>'));
  assert.ok(html.includes('<h1 data-i18n="home.heroTitle">Connect. Create. Achieve.</h1>'));
  assert.doesNotMatch(html, /aria-label="data-i18n=/);
});

test("language initialization renders local language before background account lookup", () => {
  const manager = fs.readFileSync(path.join(__dirname, "..", "public", "js", "language-manager.js"), "utf8");
  const initializeStart = manager.indexOf("async function initialize()");
  const initializeEnd = manager.indexOf("async function refreshFromAccount()", initializeStart);
  const initialize = manager.slice(initializeStart, initializeEnd);
  const localLanguageAt = initialize.indexOf("await setLanguage(initialLanguage, { persist: false })");
  const accountFetchAt = initialize.indexOf('fetch("/api/users/language"');
  assert.ok(localLanguageAt >= 0);
  assert.ok(accountFetchAt > localLanguageAt, "account lookup must not block first language render");
  assert.match(initialize, /const initialLanguage = saved \|\| detectDeviceLanguage\(\)/);
  assert.match(manager, /if \(!dictionaryReady\) return/);
});
