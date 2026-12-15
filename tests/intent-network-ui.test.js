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

test("renders outgoing pending requests with a cancel action", () => {
  assert.match(source, /r\.status==="pending"&&!incoming/);
  assert.match(source, /data-action="cancel"/);
  assert.match(source, /action==="cancel"/);
  assert.ok(source.includes('api("/requests/"+encodeURIComponent(id)+"/cancel"'));
});

test("refreshes the request list after sending a connection request", () => {
  assert.match(source, /toast\("Connection request sent\."\);b\.textContent="Sent";await loadRequests\(\)/);
});

test("escapes untrusted text before inserting it into HTML", () => {
  assert.match(source, /function esc\(v\)/);
  assert.match(source, /\.replace\(\/\[&<>"'\]/);
});

test("uses bearer authentication for Intent Network API calls", () => {
  assert.match(source, /Authorization:"Bearer \"\+token/);
});

test("provides an owner control to pause and resume an expert profile", () => {\n  assert.match(html, /id="expertToggle"[^>]*hidden/);\n  assert.match(source, /api\("\/api\/experts\/me\/status",\{method:"PATCH"/);\n  assert.match(source, /nextStatus==="paused"\?"Resume Expert Profile":"Pause Expert Profile"/);\n});\n\ntest("uses English as the page and preferred-language default", () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<option value="en" selected>English<\/option>/);
  assert.doesNotMatch(html, /Ƙirƙiri|Ka bayyana|Mutanen da za su taimaka/);
});
