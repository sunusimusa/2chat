# 2Chat International Payment Presentation

## Current implementation

- Paystack remains the payment processor for Coin purchases, personal Verified Badge subscriptions, and Page Verification.
- All existing payment orders, Paystack initialization requests, and server-side verification checks remain NGN-denominated.
- The UI detects a supported currency from the customer's browser locale and shows an indicative equivalent beside the NGN list price.
- Indicative conversions use cached NGN-based FX rates from open.er-api.com. The API response is cached for six hours.
- The estimate is display-only. It is not a quote, does not alter the NGN amount sent to Paystack, and does not guarantee the exact amount shown on a customer's card statement.
- Paystack checkout remains NGN. The customer's card issuer/payment network determines any conversion into the card's billing currency and may apply its own exchange rate or fees.
- If the FX service is unavailable or the browser locale is not mapped, the app continues to show the NGN price. It must not invent or retain a hard-coded exchange rate.

## Security invariants

- The browser never chooses or submits the amount to charge.
- Coin package prices and verification prices are loaded and enforced by the server.
- Payment verification continues to compare the Paystack transaction amount, currency, status, and reference against the server-side order before granting coins or activating verification.
- No payment is marked paid from a browser redirect alone.
- No wallet balance, coin balance, or verification status is changed by currency display logic.

## Scope limitation

This is localized price presentation with NGN settlement, not true multi-currency charging or USD/GBP settlement. Enabling actual foreign-currency charges or foreign-currency payouts requires separate Paystack account/product eligibility and settlement configuration checks.
