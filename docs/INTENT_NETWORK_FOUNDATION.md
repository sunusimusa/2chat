# 2Chat Intent Network — Product & Engineering Foundation

## Status
The Intent Network MVP is integrated on `main` and is active in the application. This document records the product foundation and remaining roadmap; it is not a statement that every planned enhancement is complete.

## Product thesis
2Chat should help people move from an expressed intention to useful human connections and measurable progress. The central loop is:

**Intent → Discover → Connect → Collaborate → Achieve**

The differentiator is not a new feed tab. It is an intent-led network where people can find relevant people, knowledge, communities and opportunities, with transparent reasons for each recommendation.

## Existing foundation (preserve)
The repository already has 2Chat Goals:
- Goals and milestones are private by default and owner-scoped.
- Hausa/English keyword and synonym expansion is deterministic.
- Discovery currently finds approved public Posts and Shorts, derives creators from matching content, and scores public Groups lexically.
- Existing APIs live under authenticated `/api/goals`.
- Existing Goals UI and client code are standalone.

The current system now provides direct person-to-person matching through the separate Intent Network layer. Matching remains deterministic and rule-based; it is not semantic AI. Do not rebuild or replace the existing Goals feature.

## MVP boundary
Build a separate Intent Network layer that can later be surfaced from Goals and other 2Chat surfaces.

### Member intent profile
A member can optionally publish a structured intent card containing:
- what they need help with;
- what they can offer (skills, experience, mentoring, collaboration);
- relevant topic/category and language;
- collaboration mode (learn together, mentor, project partner, service/help);
- optional availability and broad region/time zone;
- visibility and expiry controls.

Do not automatically publish a private Goal. The member must explicitly create/share an intent card and choose its audience.

### Matching
Initial matching must be explainable and deterministic (no paid API key required):
- compare need/offering, category, language, collaboration mode and optional availability;
- exclude self, blocked users, hidden/expired cards and incompatible visibility;
- return a short reason for every match;
- avoid presenting lexical similarity as proof of expertise or trust.

AI can be added later behind a server-side provider interface, only after consent, privacy review, cost limits, caching and measurable benefit. Never put provider keys in browser code.

### Connection flow
1. Discover a suggested person and see why they match.
2. Send a rate-limited connection request with a short optional note.
3. Recipient accepts or declines.
4. Only after acceptance may the app expose the next permitted collaboration step (e.g. open existing 2Chat chat route).
5. Either member can block/report and withdraw.

No automatic DM, no scraping of private goals, and no public disclosure of a user's private Goal.

## Privacy and abuse requirements
- Private-by-default; explicit opt-in for each shareable intent card.
- Store owner ID and enforce ownership on every write.
- Respect both directions of block relationships.
- Validate and bound text fields; escape user-generated text in UI.
- Rate-limit intent creation, discovery and connection requests.
- Provide pause, edit, expiry and delete controls.
- Do not expose exact location; use broad region only if user chooses.
- Do not label a member verified or expert without a separate verification process.
- Keep an audit trail for connection request state changes without storing unnecessary sensitive text.

## Proposed implementation sequence
1. **Repository and integration audit** — completed for the existing Goals foundation, routes, models, client and package scripts.
2. **Data model and policy tests** — define IntentCard and ConnectionRequest models; test privacy, visibility, blocks, expiry and ownership.
3. **Authenticated APIs** — create/update/pause/delete own intent card; discover eligible cards; send/accept/decline/cancel requests.
4. **Deterministic matching service** — transparent weighted scoring with unit tests; no external AI dependency.
5. **Isolated UI** — responsive Intent Network page/components, initially linked from a safe development entry point.
6. **Integration and regression** — preserve Goals, Chat, Shorts, Groups, auth and existing routes; run relevant tests.
7. **Optional AI enhancement** — only after real usage evidence and a privacy/cost design.

## Non-goals for the first release
- Replacing the Home feed, Chat, Shorts or Groups.
- Rewriting 2Chat Goals.
- Automatically reading or publishing private Goals.
- Paid AI dependency.
- Public reputation scores or unverified skill badges.
- Claims that the network guarantees jobs, customers or successful outcomes.

## Acceptance criteria for the first usable MVP
- A member can create an explicitly shareable intent card and later pause/delete it.
- A member can discover only cards they are allowed to see.
- Every result has a human-readable match explanation.
- A member can request a connection; the recipient controls acceptance.
- Blocks and privacy settings are enforced server-side.
- No private Goal data is returned to another user.
- Existing Goals tests and core app regression tests remain green.


## Implemented on `main`
The first backend foundation slice is now present:
- `models/IntentCard.js` — opt-in shareable card, private Goals remain separate.
- `models/ConnectionRequest.js` — recipient-controlled request lifecycle.
- `utils/intentNetworkMatcher.js` — deterministic, explainable lexical matching with no external API.
- `controllers/intentNetworkController.js` and `routes/intentNetworkRoutes.js` — authenticated card CRUD, discovery, and connection request endpoints.
- `server.js` mounts the new router at `/api/intent-network`; existing `/api/goals` routes are untouched.
- `tests/intent-network-matcher.test.js` and `npm run test:intent-network` cover the pure matching utility.

### Current API surface
All routes require the existing Bearer-token auth middleware:
- `GET /api/intent-network/cards`
- `POST /api/intent-network/cards`
- `PATCH /api/intent-network/cards/:cardId`
- `DELETE /api/intent-network/cards/:cardId`
- `GET /api/intent-network/cards/:cardId/matches`
- `POST /api/intent-network/cards/:cardId/requests`
- `GET /api/intent-network/requests`
- `PATCH /api/intent-network/requests/:requestId/respond`
- `PATCH /api/intent-network/requests/:requestId/cancel`

### Release validation
- Core controller and UI regression tests are present and run in CI.
- Continue end-to-end testing with separate accounts for owner isolation, visibility, blocks, expiry, duplicate requests, recipient-only responses and accepted chat handoff.
- Keep matching explainable and do not present it as proof of expertise or trust.


## Current production implementation notes

The production Intent Network now includes:
- Member-owned Intent Cards with edit, pause, delete, broad region, availability, expiry, and explicit visibility.
- Private Goal-to-Intent draft handoff that does not publish a Goal automatically.
- Deterministic relevance matching with human-readable reasons; this is lexical/rule-based, not semantic AI.
- Recipient-controlled connection requests, bilateral block/account-state checks, and accepted-connection handoff to existing 2Chat chat.
- My Network connection management and conditional Expert Verification badges.
- Expert Verification requests and admin-only review actions, with audit logging.

Recent verification work:
- A member submits their name, qualifications and optional evidence URL; status becomes pending.
- Admin-only review can approve or reject; rejection requires a review note.
- Only profiles whose stored status is verified receive the Verified badge.
- Verification means 2Chat admin reviewed submitted evidence; it is not an external government or licensing-body certification.

## Current implementation status — 17 December 2026

### Expert pricing and checkout currency
- The Paystack expert-booking checkout currently charges and verifies NGN amounts only.
- The Expert Profile UI now exposes NGN only; the profile API rejects USD, GBP and EUR until the complete checkout, settlement and refund path supports those currencies.
- Booking creation still rejects legacy paid profiles carrying a non-NGN currency. Owners must update those profiles to NGN before paid bookings can be requested.
- Multi-currency support is deliberately deferred. Do not convert or relabel a foreign-currency amount as NGN; add each currency only after provider-account eligibility, subunit handling, settlement, refunds and reconciliation are implemented and tested.

### Dynamic Intent Network localization
- The Intent Network page now loads the shared language manager before its page script.
- Client-rendered Intent Cards, match states, connection requests, expert discovery/profile states, booking cards and booking actions use shared translation dictionaries for English, Hausa, French, Spanish and Arabic.
- Dynamic UI is re-rendered or refreshed after a language-change event. Arabic direction remains controlled by the shared language manager.
- This is not yet a claim that every static label or every server-generated API validation/error message on the page is translated. Continue auditing the remaining static copy and API responses.

### Remaining work, in priority order
1. **Complete the translation audit.** Review every static label, placeholder, modal, menu, API validation/error response and edge state on both `intent-network.html` and `intent-network-profile.html` in all five supported languages. Confirm Arabic RTL layout.
2. **Booking and payment QA.** Run two-account tests for free booking, verified paid booking, expert accept/decline, booking conflicts, Paystack test-mode initialization, successful and unsuccessful verification, duplicate callbacks, cancellation and admin refund review. Automated mocked tests do not prove a live test-mode transaction.
3. **Connection end-to-end QA.** With separate accounts, test discover, send, accept, decline, cancel, remove connection, block in both directions, visibility rules, duplicate requests and accepted-chat handoff.
4. **Operational policies.** Publish clear rules for expert evidence review, verification expiry/revocation/appeals, booking cancellations, no-shows, refunds, disputes, reporting and moderation.
5. **Only after evidence:** consider semantic matching. Preserve the deterministic matcher as a fallback; require opt-in/privacy review, measurable relevance improvement, server-side provider keys, caching and strict cost controls.

### Validation boundary
- Add/maintain regression tests for NGN-only pricing enforcement, dynamic translation bindings and dictionary parity across all five languages.
- CI success is necessary but not sufficient. Real two-account Android/WebView testing and Paystack test-mode verification remain required.
- No Release AAB should be built until the user explicitly requests it after the planned QA.


## Manual two-account and Paystack test checklist

Automated tests use isolated mocks. Before treating the booking and connection journeys as production-ready, run this checklist on a staging deployment with two separate test accounts and Paystack test credentials only.

### Test setup
- Account A: expert / Intent Card owner.
- Account B: learner / person discovering and requesting a connection.
- Use a staging environment, unique test profiles and test-only payment credentials. Never paste secret keys into the browser, chat, screenshots or GitHub.
- Set each paid expert profile to NGN and verify that the displayed amount is the exact amount the expert configured.

### Connection journey
1. A creates a **public** Intent Card. B discovers it and sees the card and a matching reason.
2. A creates a **private** card. B must not discover it or send a request to it.
3. A creates a **followers-only** card. A non-follower B must not see it; follow A in the test environment and confirm the expected access.
4. B sends a connection request. A sees it as incoming and can accept or decline it.
5. Confirm B cannot accept/decline its own outgoing request. B can cancel only the request B sent.
6. After A accepts, both accounts see the accepted connection in My Network and the Message action opens the existing 2Chat conversation with the correct member.
7. Repeat with decline, cancel, remove connection and duplicate request attempts.
8. Block B from A, then reverse the block direction. Confirm discovery, requests, network lists and profile actions respect either direction of the block.
9. Pause, expire and delete an Intent Card. Confirm it is no longer discoverable to accounts that should not see it.

### Free booking journey
1. A creates an active Expert Profile with service type Free.
2. B requests a future exact-hour Chat, Voice or Video session.
3. A accepts. The booking becomes confirmed without a payment action.
4. Confirm the booking appears in both accounts with the same time, session format and status.
5. Try booking A's own profile, a blocked profile, an unavailable account and an occupied time slot. Each attempt must be rejected safely.

### Paid booking journey — test mode only
1. A has a verified Expert Profile with a positive NGN price. Confirm unverified experts cannot accept paid booking requests.
2. B requests a paid session. A accepts; B sees Payment pending.
3. B initializes the Paystack test transaction. Confirm the amount sent to Paystack is the configured NGN price converted to kobo, not a client-supplied amount.
4. Complete a controlled Paystack test transaction. Verify the booking only after the server verifies the exact amount, NGN currency and unique reference.
5. Send/replay the same webhook event. Confirm duplicate delivery does not create a second confirmation or refund.
6. Use test-only failure/mismatch cases for wrong amount, wrong currency, wrong reference and invalid signature. None may confirm the booking.
7. Cancel before payment: the booking should cancel without a refund. Cancel after verified payment: it should enter the admin refund-review queue.
8. Review a refund in the admin test environment. Confirm a refund is marked complete only after Paystack confirms the exact refund reference, amount and currency. Test failed and needs-attention states.
9. Confirm the booking slot is released only in the intended terminal states.

### Currency regression
- New Expert Profiles can save NGN only.
- USD, GBP and EUR are rejected by the profile API until full checkout, settlement and refund support is implemented.
- Legacy non-NGN paid-only profiles must not offer a paid booking action. Legacy both-mode profiles may still offer a free session, but not a non-NGN paid session.
- Do not convert a USD/GBP/EUR amount into NGN by merely changing the currency label.

### Localization and layout
- Repeat the main Intent Card, connection, Expert Profile and booking journeys in English, Hausa, French, Spanish and Arabic.
- Change the language while the Intent Network page is open. Confirm dynamic cards, requests, expert results, booking states and buttons refresh without logging out.
- In Arabic, verify RTL alignment, dialogs, forms, action buttons, cards and navigation on a narrow Android screen.
- Record any remaining English API validation messages or static labels as localization defects; the current dynamic translation pass does not claim every server-generated error has been translated.
