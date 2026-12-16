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

The current system does **not** yet provide direct person-to-person matching based on members' skills, offers, needs, availability or consent. It is not semantic AI. Do not rebuild or replace the existing Goals feature.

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

### Remaining before a user-facing release
- Add controller/API tests for owner isolation, visibility, blocks, expiry, duplicate requests, and recipient-only responses.
- Review request lifecycle and privacy with the real account/block/follow behavior.
- Build the UI and connect accepted connections to existing Chat only after explicit acceptance.
- Run the new test command and existing Goals regression suite in CI.
- Add integration/regression checks before considering merge. This branch is not production-enabled yet.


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

## Remaining roadmap (not yet implemented)
1. **Semantic matching** — consider a measured, privacy-reviewed enhancement beyond lexical overlap. Keep deterministic fallback and explain match reasons.
2. **Paid booking** — define booking lifecycle, provider onboarding, payment provider integration, refunds, cancellations, disputes, fraud controls and auditability before implementation.
3. **Expert verification operations** — define acceptable evidence, reviewer checklist, re-submission rules, expiry/revocation and appeal process.
4. **End-to-end production QA** — test with separate real accounts across Android browser/WebView, including blocked users, private/follower cards, expired cards, duplicate requests, admin review and messaging.
