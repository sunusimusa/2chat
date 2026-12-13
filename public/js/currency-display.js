(function () {
  "use strict";
  const REGION_CURRENCY = {
    US: "USD", GB: "GBP", IE: "EUR", DE: "EUR", FR: "EUR", IT: "EUR",
    ES: "EUR", NL: "EUR", BE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
    GR: "EUR", LU: "EUR", CY: "EUR", MT: "EUR", SK: "EUR", SI: "EUR",
    EE: "EUR", LV: "EUR", LT: "EUR", CA: "CAD", AU: "AUD",
    NZ: "NZD", IN: "INR", ZA: "ZAR", KE: "KES", GH: "GHS",
    AE: "AED", SA: "SAR", JP: "JPY", CH: "CHF", CN: "CNY"
  };
  let ratesPromise = null;

  function preferredCurrency() {
    const locales = [navigator.language].concat(navigator.languages || []);
    for (const locale of locales) {
      try {
        const region = new Intl.Locale(locale).region;
        if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region];
      } catch (_) {}
    }
    return "NGN";
  }

  function format(amount, currency) {
    return new Intl.NumberFormat(navigator.language || "en", {
      style: "currency",
      currency
    }).format(amount);
  }

  function loadRates() {
    if (!ratesPromise) {
      ratesPromise = fetch("/api/payments/currency-presentation", {
        headers: { Accept: "application/json" }
      }).then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success || !data.rates) {
          throw new Error("Currency estimates unavailable.");
        }
        return data.rates;
      }).catch(error => {
        ratesPromise = null;
        throw error;
      });
    }
    return ratesPromise;
  }

  async function renderLocalPrices() {
    const nodes = Array.from(document.querySelectorAll("[data-ngn-price]"))
      .filter(node => !node.dataset.localPriceDone);
    if (!nodes.length) return;

    const currency = preferredCurrency();
    if (currency === "NGN") {
      nodes.forEach(node => { node.dataset.localPriceDone = "1"; });
      return;
    }

    let rates;
    try {
      rates = await loadRates();
    } catch (_) {
      return;
    }

    const rate = Number(rates[currency]);
    if (!Number.isFinite(rate) || rate <= 0) return;

    nodes.forEach(node => {
      if (node.dataset.localPriceDone) return;
      const ngn = Number(node.dataset.ngnPrice);
      if (!Number.isFinite(ngn) || ngn <= 0) return;
      const note = document.createElement("small");
      note.className = "twochat-local-price";
      note.textContent = "≈ " + format(ngn * rate, currency) + " (estimate)";
      node.insertAdjacentElement("afterend", note);
      node.dataset.localPriceDone = "1";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderLocalPrices);
  } else {
    renderLocalPrices();
  }

  const observer = new MutationObserver(() => renderLocalPrices());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.TwoChatCurrencyDisplay = { refresh: renderLocalPrices, preferredCurrency };
})();
