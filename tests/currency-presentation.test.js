"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { getNgnRates, getCurrencyPresentation } = require("../services/currencyPresentationService");

test("currency presentation exposes display-only NGN settlement", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ result: "success", rates: { USD: 0.00065, GBP: 0.00051, EUR: 0.00060, CAD: 0.00089, AUD: 0.00102 } })
  });
  try {
    const data = await getCurrencyPresentation();
    assert.equal(data.baseCurrency, "NGN");
    assert.equal(data.checkoutCurrency, "NGN");
    assert.equal(data.displayOnly, true);
    assert.equal(data.rates.USD, 0.00065);
    assert.equal(data.rates.GBP, 0.00051);
  } finally {
    global.fetch = originalFetch;
  }
});
