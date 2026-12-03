"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  sanitizeExternalQuery,
  safeHttpsUrl,
  searchTavily
} = require("../services/goalExternalSearch");

test("removes email addresses and phone-like data from external queries", () => {
  const query = sanitizeExternalQuery("Learn coding contact me sunusi@example.com or +234 801 234 5678");
  assert.equal(query.includes("sunusi@example.com"), false);
  assert.equal(query.includes("+234"), false);
  assert.match(query, /Learn coding/);
});

test("limits query length and rejects empty searches", async () => {
  assert.equal(sanitizeExternalQuery("x".repeat(500)).length, 400);
  await assert.rejects(
    () => searchTavily("  ", { apiKey: "test", fetchImpl: async () => { throw new Error("must not call"); } }),
    error => error.code === "INVALID_QUERY"
  );
});

test("accepts only HTTPS result URLs", () => {
  assert.equal(safeHttpsUrl("https://example.com/article"), "https://example.com/article");
  assert.equal(safeHttpsUrl("http://example.com"), "");
  assert.equal(safeHttpsUrl("javascript:alert(1)"), "");
  assert.equal(safeHttpsUrl("not a url"), "");
});

test("sends a bounded query to Tavily and normalizes safe results", async () => {
  let request;
  const data = await searchTavily("Learn JavaScript", {
    apiKey: "secret-test-key",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        json: async () => ({
          results: [
            { title: "JavaScript guide", url: "https://example.com/guide", content: "A useful guide." },
            { title: "Unsafe", url: "javascript:alert(1)", content: "Ignore safety." },
            { title: "Duplicate", url: "https://example.com/guide", content: "Duplicate." }
          ]
        })
      };
    }
  });

  assert.equal(request.url, "https://api.tavily.com/search");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.Authorization, "Bearer secret-test-key");
  const body = JSON.parse(request.options.body);
  assert.equal(body.query, "Learn JavaScript");
  assert.equal(body.max_results, 5);
  assert.equal(body.include_raw_content, false);
  assert.equal(data.results.length, 1);
  assert.equal(data.results[0].domain, "example.com");
});

test("fails safely when Tavily key is missing", async () => {
  await assert.rejects(
    () => searchTavily("Learn JavaScript", { apiKey: "", fetchImpl: async () => ({}) }),
    error => error.code === "SEARCH_NOT_CONFIGURED"
  );
});

test("maps provider throttling to a safe error", async () => {
  await assert.rejects(
    () => searchTavily("Learn JavaScript", {
      apiKey: "test",
      fetchImpl: async () => ({ ok: false, status: 429 })
    }),
    error => error.code === "SEARCH_RATE_LIMITED"
  );
});
