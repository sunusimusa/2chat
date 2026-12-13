(function () {
  "use strict";
  const REGION_CURRENCY = {
    US: "USD", GB: "GBP", IE: "EUR", DE: "EUR", FR: "EUR", IT: "EUR",
    ES: "EUR", NL: "EUR", BE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
    GR: "EUR", LU: "EUR", CY: "EUR", MT: "EUR", SK: "EUR", SI: "EUR",
    EE: "EUR", LV: "EUR", LT: "EUR", CA: "CAD", AU: "AUD"
  };
  let rendering = false;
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
      style: "currency", currency, maximumFractionDigits: currency === "NGN" ? 0 : 2
    }).format(amount);
  }
  async function renderLocalPrices() {
    if (rendering) return;
    rendering = true;
    try {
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
      const response = await fetch("/api/payments/currency-presentation", { headers: { Accept: "application/json" } });
      const data = await response.json();
      if (!response.ok || !data.success || !data.rates) return;
      rates = data.rates;
    } catch (_) { return; }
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
    } finally {
      rendering = false;
    }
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
