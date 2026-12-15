"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "../public/js/intent-network.js"),
  "utf8"
);

test("renders outgoing pending requests with a cancel action", () => {
  assert.match(source, /r\.status===\"pending\"&&!incoming/);
  assert.match(source, /data-action=\"cancel\"/);
  assert.match(source, /data-action="cancel"/);
  assert.match(source, /action==="cancel"/);
  assert.ok(source.includes('api("/requests/"+encodeURIComponent(id)+"/cancel"'));
});

test("refreshes the request list after sending a connection request", () => {
  assert.match(source, /toast\("An aika connection request\."\);b\.textContent="An aika";await loadRequests\(\)/);
});

test("escapes untrusted text before inserting it into HTML", () => {
  assert.match(source, /function esc\(v\)/);
  assert.match(source, /\.replace\(\/\[&<>"'\]/);
});

test("uses bearer authentication for Intent Network API calls", () => {
  assert.match(source, /Authorization:"Bearer \"\+token/);
});
