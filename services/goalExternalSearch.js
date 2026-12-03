"use strict";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const MAX_QUERY_LENGTH = 400;
const MAX_RESULTS = 5;

function sanitizeExternalQuery(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, " ")
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

async function searchTavily(query, options = {}) {
  const apiKey = options.apiKey || process.env.TAVILY_API_KEY;
  const fetchImpl = options.fetchImpl || global.fetch;
  if (!apiKey) {
    const error = new Error("External search is not configured yet.");
    error.code = "SEARCH_NOT_CONFIGURED";
    throw error;
  }
  if (typeof fetchImpl !== "function") {
    const error = new Error("External search is unavailable on this server.");
    error.code = "SEARCH_UNAVAILABLE";
    throw error;
  }

  const cleanQuery = sanitizeExternalQuery(query);
  if (cleanQuery.length < 3) {
    const error = new Error("Enter a more specific search phrase.");
    error.code = "INVALID_QUERY";
    throw error;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetchImpl(TAVILY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        query: cleanQuery,
        search_depth: "basic",
        topic: "general",
        max_results: MAX_RESULTS,
        include_answer: false,
        include_raw_content: false,
        include_images: false
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const error = new Error(response.status === 429
        ? "External search limit reached. Please try again later."
        : "The external search provider could not complete this request.");
      error.code = response.status === 429 ? "SEARCH_RATE_LIMITED" : "SEARCH_PROVIDER_ERROR";
      throw error;
    }

    const payload = await response.json();
    const seen = new Set();
    const results = (Array.isArray(payload.results) ? payload.results : [])
      .slice(0, MAX_RESULTS)
      .map(item => {
        const url = safeHttpsUrl(item && item.url);
        if (!url || seen.has(url)) return null;
        seen.add(url);
        let domain = "";
        try { domain = new URL(url).hostname.replace(/^www\./, ""); } catch {}
        return {
          title: String(item.title || "Untitled source").slice(0, 180),
          url,
          domain,
          snippet: String(item.content || "").slice(0, 600),
          publishedDate: item.published_date ? String(item.published_date).slice(0, 40) : null
        };
      })
      .filter(Boolean);

    return { query: cleanQuery, results };
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("External search timed out. Please try again.");
      timeoutError.code = "SEARCH_TIMEOUT";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { searchTavily, sanitizeExternalQuery, safeHttpsUrl };
