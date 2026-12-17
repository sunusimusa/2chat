"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const lock = JSON.parse(fs.readFileSync(path.join(__dirname, "../package-lock.json"), "utf8"));

function versionOf(name) {
  const entry = lock.packages["node_modules/" + name];
  assert.ok(entry, name + " must exist in package-lock.json");
  return entry.version;
}

function atLeast(actual, minimum) {
  const a = actual.split(".").map(Number);
  const b = minimum.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return true;
}

test("direct database and upload parsers use patched security releases", () => {
  assert.ok(atLeast(versionOf("mongoose"), "9.13.6"), "Mongoose must include the security fix release");
  assert.ok(atLeast(versionOf("mongodb"), "7.8.0"), "MongoDB driver must include SRV and OIDC security fixes");
  assert.ok(atLeast(versionOf("file-type"), "22.3.0"), "file-type must include malformed ASF parser fix");
});

test("realtime and websocket transitive dependencies use patched releases", () => {
  assert.ok(atLeast(versionOf("engine.io"), "6.6.13"));
  assert.ok(atLeast(versionOf("socket.io-adapter"), "2.5.9"));
  assert.ok(atLeast(versionOf("ws"), "8.23.0"));
  assert.ok(atLeast(versionOf("websocket-driver"), "0.8.3"));
  assert.ok(atLeast(versionOf("semver"), "7.8.6"));
});
