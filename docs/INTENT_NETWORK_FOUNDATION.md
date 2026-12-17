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

## Verified implementation snapshot — 17 December 2026

This section records repository implementation and automated-test coverage. It does not claim that live Paystack transactions, production deployment, or every real-account journey have been independently verified.

### Implemented in the repository
- **Intent Cards:** authenticated create, list, edit, pause/resume and delete; owner-scoped writes; private/public/followers visibility; expiry, availability and broad region fields.
- **Matching:** deterministic lexical/synonym matching with score explanations. It is not semantic AI and does not verify a person's skills.
- **Connection lifecycle:** rate-limited requests; recipient-only accept/decline; requester cancellation; duplicate-request protection; checks for blocked, suspended/deletion-scheduled accounts; accepted connections can hand off to existing 2Chat chat.
- **My Network:** connection and invitation management through the professional connection layer.
- **Expert profiles:** create/update, pause/resume, discover/filter, language and teaching-level metadata.
- **Expert verification:** evidence-document upload, pending review, admin-only approve/reject, secure short-lived document access and audit logging. A 2Chat Verified badge means an internal 2Chat review only; it is not government or external licensing certification.
- **Expert bookings:** booking requests, expert accept/decline, 60-minute chat/voice/video sessions, Paystack initialization and server-side transaction verification, webhook verification, cancellation/completion states, refund requests and admin refund review are implemented in the repository.
- **Automated tests:** the Intent Network workflow covers syntax checks and the matcher, UI, controller-security, expert-profile, booking and Paystack webhook/refund test suites.

### Known limitations and release blockers
1. **Currency mismatch — fix before offering international paid bookings.** The Expert Profile UI currently lets providers select NGN, USD, GBP or EUR, but the paid-booking controller currently accepts NGN only and rejects other currencies. Until currency support and settlement rules are implemented and tested, the UI must not imply that USD/GBP/EUR paid bookings can be completed.
2. **Intent Network localization is incomplete.** The page loads the shared language manager and some static elements have translation keys, but much of the page's text is generated by `public/js/intent-network.js` (cards, match results, requests, toasts, expert listings and booking interactions) and is still hard-coded in English. Audit and translate both static and dynamically generated UI across English, Hausa, French, Spanish and Arabic; preserve Arabic RTL.
3. **Expert verification operations need a written policy.** Define evidence acceptance criteria, reviewer checklist, resubmission limits, expiry/revocation, appeals, reviewer access controls and handling of fraudulent documents before scaling verification.
4. **Booking operations need a published policy and live validation.** Define booking cancellation windows, no-show handling, refunds, disputes, provider payout/settlement, fraud review, customer support and transaction reconciliation. Automated tests use mocked Paystack responses; complete controlled test-mode transactions and webhook checks before production launch.
5. **Reporting and abuse handling need an end-to-end review.** Verify that users can report problematic profiles/requests and that moderation has an auditable response path; blocking alone is not a complete reporting workflow.
6. **Production end-to-end QA remains outstanding.** Use at least two separate test accounts on Android browser/WebView to verify card visibility, followers-only access, expiry, bilateral blocks, duplicate requests, recipient-only responses, accepted chat handoff, expert verification, booking conflicts, payment confirmation, cancellations and refunds. The automated tests do not replace this real-account QA.
7. **Matching quality remains intentionally basic.** Current matching is lexical and synonym-based. Measure relevance and false positives using real opt-in test data before considering semantic/AI matching; keep a deterministic fallback and show explainable reasons.

### Recommended next implementation order
1. Fix the currency-selection mismatch (or temporarily restrict the UI to NGN) and test the booking/payment lifecycle.
2. Complete Intent Network localization, including JavaScript-rendered states and the member-profile page.
3. Finalize verification, cancellation, refund, dispute, reporting and moderation policies.
4. Run the two-account Android/WebView end-to-end QA matrix and resolve defects.
5. Only then evaluate semantic matching or additional AI features, based on evidence and privacy/cost review.

### Validation recorded on 17 December 2026
- The `main` branch at the time of this review was `b45dfbdc80f1fa8ce5236ea1a9190717aaf24eba`.
- The GitHub Actions push runs associated with that commit reported success for **2Chat Pages Tests**, **2Chat Language Tests**, **Build 2Chat Debug APK**, and **2Chat Intent Network Tests**.
- The user manually confirmed that changing interface languages worked in the screens they tested. This is not a substitute for the Intent Network-specific dynamic-content localization audit above.
- No new release AAB was requested or built as part of this documentation update.
