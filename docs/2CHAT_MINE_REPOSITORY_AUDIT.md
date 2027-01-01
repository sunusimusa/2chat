# 2Chat Mine — Repository Integration Audit

**Date:** 2027-01-01  
**Repository:** `sunusimusa/2chat`  
**Reviewed ref:** `main` (commit `a09aa817e482859a875b7796c3b3d815643916b6`)  
**Related specification:** `docs/2CHAT_MINE_SYSTEM_SPEC.md`  
**Scope:** Read-only source inspection. No runtime code was changed by this audit.

## 1. Existing application structure

The repository is an Express application with a single `server.js` entry point, Mongoose models, route modules, controllers, and a static frontend under `public/`.

Relevant existing patterns:
- `server.js` imports route modules and mounts API prefixes.
- `routes/earnRoutes.js` applies `middleware/auth` to the whole Earn router before exposing its endpoints.
- `middleware/auth.js` validates Bearer JWTs, checks token version, suspension, and pending account deletion, then sets `req.user`.
- The frontend uses authenticated fetch requests with the Bearer token.
- `package.json` uses Node's built-in test runner and has a dedicated `test:earn` command.

## 2. Existing Earn system — reuse patterns, not its ledger

Inspected:
- `config/earnPolicy.js`
- `controllers/earnController.js`
- `models/EarnLedger.js`
- `routes/earnRoutes.js`
- `public/earn.html`
- `public/js/earn.js`
- `tests/earn-controller.test.js`
- `docs/2CHAT_EARN_POLICY.md`

Existing Earn behavior includes:
- Dedicated append-only `EarnLedger`.
- Unique idempotency key for each award.
- Server-derived `Africa/Lagos` day key.
- One daily check-in award per Nigeria calendar day.
- Automatic daily community rewards for qualifying Posts and approved Shorts.
- One-time profile completion reward.
- Server-owned daily quiz answer validation.
- Explicitly disabled cash redemption and 2Chat Coin conversion.

**Integration decision:** Mine should have its own session model and its own append-only Mine ledger. Do not add mining claim types to `EarnLedger`, do not write Mine rewards into Wallet coin fields, and do not treat the Earn points balance as Mine Points. Reuse the existing authentication, Nigeria-day calculation pattern, idempotency discipline, and test style.

## 3. API integration point

The existing server mounts Earn under `/api/earn` and the Earn router applies authentication at router level.

Recommended Mine integration:
- New `routes/mineRoutes.js`, mounted at `/api/mine`.
- New `controllers/mineController.js`.
- New models for sessions and Mine ledger.
- New policy module under `config/`.
- Router-wide authentication using the existing `middleware/auth`.

Do not modify Earn route behavior to make Mine work.

## 4. Frontend integration point

The current Earn page is `public/earn.html` with `public/js/earn.js` and `public/css/earn.css`. The home page includes a link to Earn.

Recommended Mine frontend structure:
- New `public/mine.html`.
- New `public/css/mine.css`.
- New `public/js/mine.js`.
- Add a Mine navigation entry only after inspecting the current shared navigation on all relevant pages and confirming the correct location. Avoid changing unrelated Home/Earn/Wallet navigation as a side effect.

The supplied image is a two-screen concept board. On a phone, implement its content as a responsive vertical dashboard, not as two side-by-side phone mockups. Reuse the same visual hierarchy and styling cues.

## 5. Security and correctness requirements derived from current architecture

1. All Mine endpoints must be authenticated.
2. The server owns session start/end timestamps and reward calculations.
3. A session must be uniquely claimable; use database uniqueness and atomic state transition, not a client-side disabled button alone.
4. Reject new session creation while an active or claimable/unclaimed session exists.
5. A client countdown is display-only. Server time decides when a claim is eligible.
6. Use a unique idempotency key tied to the Mine session ID for the claim.
7. Keep user scoping in every read/update query; never accept a user ID from the client as the authority.
8. Task completion must be derived from trusted application records/events, not a client assertion.
9. Bound history and leaderboard query sizes.
10. Add concurrency tests for simultaneous start and claim requests.
11. Test suspended and pending-deletion accounts through the existing auth middleware.
12. Do not trust the client to submit a rate, level, multiplier, points amount, or session end time.

## 6. Policy blockers before enabling reward issuance

The current Mine spec intentionally leaves these values unapproved:
- PTS/hr at each of the ten levels.
- Level XP thresholds and activity-to-XP schedule.
- Per-task points and daily/weekly caps.
- Check-in and streak bonus schedule.
- Leaderboard scoring metric.
- Booster availability and effect.

These are not merely UI labels. They define points issuance and can create an unbounded liability or invite farming if poorly chosen. Keep the feature in a non-production/disabled state until they are versioned and approved.

## 7. Existing implementation hazards to avoid

- Earn's current points are explicitly separate from Wallet coins and future 2Chat Coin. Mine must preserve that boundary.
- Earn has a disabled “Claim points — Coming soon” control even though daily check-in awards Earn points. Do not copy this confusing control into Mine. Mine's **Claim Points** must refer specifically to a completed six-hour mining session and must be enabled only when the backend reports that session as claimable.
- The sample leaderboard names, avatars, points, and rates in the reference image are mock data. Never ship them as actual users or balances.
- The image says 24 hours, but the agreed Mine session is six hours. All user-facing copy and server policy must say six hours.
- The sample booster multipliers and task rewards are not approved policy and must not be active merely because they appear in the reference image.

## 8. Proposed implementation order

1. Finalize and version the Mine reward policy.
2. Implement and test the Mine session state machine and ledger without UI.
3. Add authenticated summary/start/claim/history endpoints.
4. Add server-verified task and check-in integration.
5. Add level progression based on verified activity XP.
6. Build the responsive Mine dashboard matching the reference.
7. Add leaderboard and disabled booster/coin information panels.
8. Run focused Mine tests and existing regression suites.
9. Open a separate implementation PR. Keep it unmerged until CI and Android real-device testing pass.

## 9. Audit conclusion

The repository has reusable foundations for authenticated Express routes, MongoDB persistence, idempotent rewards, Nigeria-time daily accounting, and Node test coverage. It does **not** currently have a Mine session engine or Mine-specific ledger. A dedicated implementation is therefore required; simply reusing Earn's balance or adding a Start Mining button to the Earn page would be architecturally incorrect.

This audit does not authorize production reward rates, paid boosters, token conversion, deployment, release build, or merge.
