"use strict";

// Indicative display-only conversion. Paystack transactions remain NGN.
const FX_URL = "https://open.er-api.com/v6/latest/NGN";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let cachedRates = null;
let cachedAt = 0;

async function getNgnRates() {
  if (cachedRates && Date.now() - cachedAt < CACHE_TTL_MS) return cachedRates;
  const response = await fetch(FX_URL, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Exchange-rate service is unavailable.");
  const payload = await response.json();
  if (payload.result !== "success" || !payload.rates || !Number.isFinite(Number(payload.rates.USD))) {
    throw new Error("Exchange-rate response is invalid.");
  }
  cachedRates = {
    USD: Number(payload.rates.USD),
    GBP: Number(payload.rates.GBP),
    EUR: Number(payload.rates.EUR),
    CAD: Number(payload.rates.CAD),
    AUD: Number(payload.rates.AUD),
    INR: Number(payload.rates.INR),
    ZAR: Number(payload.rates.ZAR),
    KES: Number(payload.rates.KES),
    GHS: Number(payload.rates.GHS),
    AED: Number(payload.rates.AED),
    SAR: Number(payload.rates.SAR),
    JPY: Number(payload.rates.JPY),
    CHF: Number(payload.rates.CHF),
    NZD: Number(payload.rates.NZD),
    CNY: Number(payload.rates.CNY)
  };
  cachedAt = Date.now();
  return cachedRates;
}

async function getCurrencyPresentation() {
  const rates = await getNgnRates();
  return {
    success: true,
    baseCurrency: "NGN",
    rates,
    source: "open.er-api.com",
    asOf: new Date(cachedAt).toISOString(),
    displayOnly: true,
    checkoutCurrency: "NGN"
  };
}

module.exports = { getNgnRates, getCurrencyPresentation };
