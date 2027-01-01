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

## 6. Implementation-readiness findings (main branch)

### Verified repository foundations
- `package.json` defines Node's built-in test runner and a dedicated `npm run test:earn` command. The app uses Express 5, Mongoose 9, and no separate test framework is declared.
- `middleware/auth.js` exports the `protect` middleware. It verifies Bearer JWTs, checks `tokenVersion`, blocks suspended accounts (unless a temporary suspension has expired), blocks pending-deletion accounts, and assigns the database user to `req.user`.
- `server.js` imports route modules and mounts Earn at `/api/earn`. A Mine router can follow this pattern and must be explicitly imported and mounted; no Mine mount currently exists in the inspected section.
- `EarnLedger` has a unique `idempotencyKey` and a compound user/time index. It is a useful pattern only; Mine must keep a separate collection and ledger.
- `EarnQuizAttempt` demonstrates a compound unique index on `{ userId, day }`.
- `User` already contains account moderation/deletion fields used by auth. No Mine-specific state is present in the inspected schema.
- `Wallet` is a distinct coin/balance model. Mine PTS must not be written into its coin or balance fields.

### Transaction support
Repository search found existing Mongoose transaction usage via `mongoose.startSession()` and `session.withTransaction()` in `services/welcomeCoinBonusService.js` and `services/coinPurchaseCreditService.js`. This confirms that the codebase already has a transaction implementation pattern. It does **not** by itself prove that the currently configured production MongoDB topology supports transactions in every environment; deployment topology and a real integration test still need confirmation.

### Transaction implementation pattern — inspected services
- `services/welcomeCoinBonusService.js` starts a Mongoose session, wraps claim-record creation, Wallet update, and user eligibility mutation in `session.withTransaction()`, then always calls `endSession()` in `finally`.
- `services/coinPurchaseCreditService.js` similarly places purchase validation, Wallet credit, and purchase-state update in a transaction.
- These are useful patterns for transaction lifecycle and multi-document consistency. Mine must not copy the Wallet mutations; its transaction should coordinate only Mine-owned session, ledger, and progress/balance projection documents.
- The inspected services generally load and mutate documents inside the transaction. Mine still needs explicit conditional state filters and unique indexes to handle competing requests safely; a transaction alone is not a substitute for concurrency guards.

### Current UI and navigation integration points
- `public/earn.html`, `public/js/earn.js`, and `public/css/earn.css` are a dedicated Earn surface. Earn currently has a disabled claim-preview control, while check-in and eligible Earn tasks are handled through Earn APIs. Mine must be a separate page and must not reuse Earn's disabled claim control or Earn JS state.
- `public/home.html` has a `home-welcome-links` discovery grid containing shortcuts for Chats, Shorts, Goals, Intent Network, Earn, and Learn Skills.
- `public/home.html` also has a five-item bottom navigation (Home, Shorts, Trending, Chats, Profile). No Mine entry exists there.
- Safe initial frontend integration candidate: create a dedicated Mine page and add one clearly labelled Mine shortcut to the existing Home discovery grid. Do not expand or reorder the five-item bottom navigation during the first Mine UI pass; preserve its existing behavior unless a separate navigation change is explicitly approved.
- No `public/mine.html`, Mine stylesheet, Mine client script, or `/api/mine` mount was found in the inspected main-branch locations. This is an inspection finding, not a claim that every repository path has been exhaustively enumerated.
### Test conventions and limitations
- `tests/earn-controller.test.js` uses `node:test`, `node:assert/strict`, and dependency mocks created around the controller source. It covers Lagos day boundaries, idempotent daily check-in, user-scoped history, and task reward behavior.
- These controller unit tests do not establish real MongoDB concurrency guarantees. Mine needs database-backed integration tests for simultaneous session starts/claims, unique-index enforcement, transaction rollback, and retry behavior, in addition to deterministic unit tests.
- The current Earn controller's `recordReward` handles duplicate-key errors as an idempotent no-op. Mine should preserve that defensive behavior while using session-scoped idempotency keys and atomic state transitions.

### Important implementation caveats
1. `middleware/auth.js` is the actual auth path; implementation imports must use `../middleware/auth` as in `routes/earnRoutes.js`.
2. The auth middleware blocks suspended and pending-deletion accounts before Mine handlers run. Mine must not duplicate or weaken those checks.
3. The existing Earn check-in is a different product and currently awards Earn points. Mine check-in must remain a separate XP event and must not call Earn reward functions.
4. `EarnLedger` has globally unique idempotency keys, so Mine must not reuse its collection or keys.
5. Transaction support exists in service code, but production transaction capability must be validated in the deployed MongoDB environment before relying on multi-document atomicity.
6. A route-level auth test should verify every Mine endpoint is protected, not merely assume router wiring is correct.

## 7. Policy status and unresolved approvals

The following are already specified in the current Mine product model and should not be described as unapproved repository blockers:
- Ten level rates: 2.0 through 6.5 PTS/hr in 0.5 increments; a six-hour session pays 12 through 39 PTS.
- Proposed cumulative XP thresholds and the activity XP schedule, including the 20 XP per-account daily cap.
- Mine daily check-in and streak rules; initial check-in grants XP only, not Mine PTS.
- Initial task catalogue is XP-only; no Mine PTS task awards.
- Weekly leaderboard is based on finalized Mine PTS credited during the Lagos week.
- Boosters are disabled/Coming Soon in the initial release.
- Mine PTS, XP, Earn points, Wallet coins, and any future 2Chat Coin remain separate.

These are documented product rules, but any item still labelled “proposed” in the specification remains subject to explicit product approval before reward issuance. Remaining governance decisions are:
- Approve or revise the XP thresholds and XP awards/caps.
- Confirm the final API/model names against repository conventions.
- Approve issuance budget and alert thresholds after a supply simulation.
- Decide ownership and process for leaderboard disqualification/reward-hold appeals.

Do not activate public rewards until the policy is versioned and approved, supply simulations are complete, and anti-abuse and issuance controls are implemented.

## 8. Existing implementation hazards to avoid

- Earn's current points are explicitly separate from Wallet coins and future 2Chat Coin. Mine must preserve that boundary.
- Earn has a disabled “Claim points — Coming soon” control even though daily check-in awards Earn points. Do not copy this confusing control into Mine. Mine's **Claim Points** must refer specifically to a completed six-hour mining session and must be enabled only when the backend reports that session as claimable.
- The sample leaderboard names, avatars, points, and rates in the reference image are mock data. Never ship them as actual users or balances.
- The image says 24 hours, but the agreed Mine session is six hours. All user-facing copy and server policy must say six hours.
- The sample booster multipliers and task rewards are not approved policy and must not be active merely because they appear in the reference image.

## 9. Proposed implementation order

1. Finalize and version the Mine reward policy.
2. Implement and test the Mine session state machine and ledger without UI.
3. Add authenticated summary/start/claim/history endpoints.
4. Add server-verified task and check-in integration.
5. Add level progression based on verified activity XP.
6. Build the responsive Mine dashboard matching the reference.
7. Add leaderboard and disabled booster/coin information panels.
8. Run focused Mine tests and existing regression suites.
9. Open a separate implementation PR. Keep it unmerged until CI and Android real-device testing pass.

## 10. Audit conclusion

The repository has reusable foundations for authenticated Express routes, MongoDB persistence, transaction patterns, idempotent rewards, Nigeria-time daily accounting, and Node test coverage. It does **not** currently have a Mine session engine or Mine-specific ledger. A dedicated implementation is therefore required; simply reusing Earn's balance or adding a Start Mining button to the Earn page would be architecturally incorrect.

This audit does not authorize production reward rates, paid boosters, token conversion, deployment, release build, or merge.


## 9. Test infrastructure and database-topology review (2027-01-01)

### Test runner and existing integration-test style
- `package.json` uses Node's built-in `node --test` runner. It defines focused scripts such as `test:earn`, `test:pages`, and other domain-specific suites; there is no separate Jest, Mocha, or Vitest dependency in the inspected package manifest.
- `tests/page-verification-http.integration.test.js` starts a real Express HTTP server on an ephemeral localhost port and sends real HTTP requests through the route and authentication middleware. Its Mongoose model methods are replaced with in-memory stubs, so it is an HTTP/router integration test, not a live-database integration test.
- `tests/earn-controller.test.js` loads the controller with mocked dependencies and validates deterministic policy behavior. It does not exercise MongoDB indexes or concurrent database writes.
- `tests/welcome-coin-bonus.test.js` provides a transaction-shaped mock whose `withTransaction` method directly executes the callback. This tests service control flow, not MongoDB transaction isolation, rollback, write conflicts, or replica-set behavior.

### MongoDB connection and transaction readiness
- `config/db.js` calls `mongoose.connect(process.env.MONGO_URI)` without explicitly setting a replica-set name, read/write concern, retry policy, or transaction capability check. The effective topology is therefore determined by the configured `MONGO_URI` and deployment provider; source inspection alone cannot establish whether every deployed environment supports transactions.
- Repository code search located existing `mongoose.startSession()` / `session.withTransaction()` use in the welcome-bonus and coin-purchase services. This proves that transaction APIs are already used by application code, but does not prove that transaction semantics have been validated against the live database topology.
- Code search for `mongodb-memory-server` and `MongoMemoryServer` returned no matches. This is a search result, not exhaustive proof that no external or separately provisioned test database exists.

### Required Mine test strategy before runtime implementation
1. Keep fast unit tests for rate calculation, six-hour boundary behavior, level thresholds, Lagos date windows, task eligibility, and stable error mapping.
2. Add HTTP-level tests following the existing Express ephemeral-server pattern to verify every Mine route is protected, request bodies cannot override user identity or reward fields, and ownership checks return safe responses.
3. Provide an explicitly isolated MongoDB integration-test URI backed by a replica set or another transaction-capable test topology. Never point destructive integration tests at production or an ordinary developer database.
4. Verify actual unique-index creation and enforcement for one active/unclaimed session per user, Mine claim idempotency, check-in per local date, and XP event idempotency.
5. Run concurrent start and claim requests against the real test database. Assert one active session and one ledger credit, with no partial state after injected failures.
6. Test transaction rollback and retry behavior against the actual MongoDB driver/Mongoose stack. Mocked `withTransaction` tests are supplemental only.
7. If the deployment database cannot guarantee the required transaction semantics, stop and redesign the consistency boundary before enabling Mine rewards; do not silently downgrade to unsafe multi-document writes.

### Current readiness conclusion
The repository has a usable unit/HTTP test convention and existing transaction-oriented service code, but the reviewed evidence does not yet establish a repeatable live-MongoDB integration harness or confirm the deployed MongoDB topology. This is a **blocking verification item** for Mine's atomic session/ledger claim design. It is not a reason to reuse EarnLedger or Wallet, and it is not permission to begin public reward issuance.


## 10. Registration, referral and activity-source audit (2027-01-01)

### Registration and referral attribution
- `routes/authRoutes.js` exposes `POST /register` with the shared `authLimiter`; the registration route does not require authenticated middleware.
- `controllers/authController.js` accepts an optional referral code, normalizes it to uppercase, validates the current eight-character hexadecimal format, resolves the referrer, and stores the referrer's ObjectId in `User.referredBy` when creating the new user.
- Registration generates a unique referral code for every new user and stores it in `User.referralCode`.
- After User creation, registration attempts to create a separate `Referral` document with `pending` status. Failure is logged and swallowed; registration continues. Consequently, `User.referredBy` can exist without a corresponding Referral document. The Mine implementation must establish a canonical attribution source and reconcile missing Referral documents safely before it issues referral rewards.
- `models/Referral.js` has a unique `inviteeId` index and stores inviterId, inviteeId, referralCode, status, qualifiedAt and rejectionReason. Reuse should be evaluated before adding a second attribution model.
- Registration currently requires username, firstName, lastName, email, password, phoneNumber and dateOfBirth, and rejects accounts under 18. The profile update handler rejects changes to firstName/lastName and permits username and bio updates. Avoid an invented profile-completion gate.
- OTP remains feature-flagged by `EMAIL_OTP_REQUIRED_ON_REGISTER`; the default registration flow does not require OTP. Mine must not change this setting or add a referral-only OTP prerequisite.

### Candidate XP event sources and trust gaps
- Message documents include sender, receiver, content/media fields and timestamps. A future meaningful-chat XP event can be derived server-side, but raw message creation must be filtered for self-messaging, empty payloads, spam and repeated low-quality activity.
- Shorts documents include moderationStatus, views and watchTime. The protected view endpoint increments a public aggregate counter. The protected watch endpoint accepts a client-provided seconds field (bounded by the controller) and updates aggregate watchTime. Neither aggregate is an adequate XP ledger or proof of a unique qualifying watch. A dedicated server-validated, deduplicated event is required before Shorts XP can be enabled.
- Shorts can be pending moderation or automatically approved depending on the moderation feature flag. Content XP must wait for the final eligible moderation status and use a stable content ID.
- Existing referral attribution and Mine referral rewards must remain separate. The broader Referral document status is not itself evidence that Mine XP has been credited.

### Blocking follow-up before Mine implementation
1. Decide canonical referral attribution: existing `User.referredBy` plus reconciled `Referral` records, or a carefully migrated alternative. Do not create duplicate attribution paths.
2. Design a safe repair job for users whose `referredBy` exists but whose Referral document is missing; make it idempotent and test duplicate-key races.
3. Specify trusted event contracts for chat and Shorts. Do not use raw aggregate counters or client-reported watch time as reward evidence.
4. Confirm content moderation transitions and event deduplication behavior before enabling post/Short XP.
5. Add integration tests for registration with/without referral code, optional OTP behavior, attribution consistency, and failure recovery.

This audit records source-level findings only. It does not claim that these flows have been changed or that Mine runtime code exists.


## 11. Operational readiness checklist (specification follow-up)

The specification now requires explicit operational controls. The repository audit has not yet established that these capabilities exist as a complete Mine-ready subsystem.

### Items requiring implementation and verification
- [ ] Versioned Mine policy configuration with immutable snapshots on sessions and ledger events.
- [ ] Integer-based PTS/XP accounting and deterministic rounding tests.
- [ ] Durable worker queue/lease pattern for qualification, referral settlement and reconciliation.
- [ ] Independent server-side kill switches for session start, claim, XP, referral, boosters and leaderboard publication.
- [ ] Structured issuance, worker-lag, transaction-error, pending-backlog and reconciliation metrics.
- [ ] Privacy-aware retention/anonymization policy for event evidence, referral records and audit logs.
- [ ] Admin review and appeal workflow with least-privilege access and immutable action audit.
- [ ] User-facing history/support reference IDs and documented dispute states.
- [ ] Android offline/reconnect, process-death, device-clock, accessibility and localization test coverage.
- [ ] Controlled rollout and rollback playbook that pauses new issuance without deleting committed ledger history.

### Important distinction
These are specification requirements, not verified existing features. Do not mark any item complete merely because an analogous mechanism exists elsewhere in 2Chat. Each item needs Mine-specific implementation evidence and tests. In particular, existing Earn idempotency or transaction-shaped mocks do not prove Mine worker safety, MongoDB transaction correctness, or operational readiness.

## 12. Account lifecycle and administrative-control audit (2027-01-01)

### Authentication, suspension and pending deletion
- `middleware/auth.js` loads the account from MongoDB, validates JWT `tokenVersion`, blocks suspended users unless a temporary suspension has expired, and blocks accounts with `deletionScheduledFor` except the authenticated `POST /cancel-deletion` request.
- `models/User.js` stores `isSuspended`, `suspendedUntil`, `deletionRequestedAt`, `deletionScheduledFor`, and deletion retry counters. The existing account lifecycle is therefore based on a mixture of account flags and dates, not a dedicated Mine status.
- `routes/userRoutes.js` applies authentication to account deletion and cancellation. Deletion requests are rate-limited; the controller requires password confirmation, rejects pending/processing withdrawals and non-zero creator cash/locked balances, and schedules deletion after a 30-day grace period.
- The account-deletion worker runs at startup and every six hours. It selects up to ten due users, performs cleanup, and increments retry counters on failure. Its `workerRunning` guard is process-local; no distributed lease or atomic claim is visible in the inspected worker. Multiple application instances therefore require a separate concurrency-safety design before a Mine cleanup step is attached.
- The worker removes user-owned content and communications, updates references in other records, and finally deletes the User document. Financial ledger documents (wallet, purchases, gifts and withdrawals) are explicitly retained for accounting, fraud prevention and legal recordkeeping. The inspected worker does not yet define Mine-specific XP/PTS ledger retention, anonymization, referral attribution cleanup, or leaderboard erasure because Mine collections do not exist.
- Mine must not assume that a user's Mine balance should be deleted with the User document. Before implementation, define how committed PTS/XP ledger evidence, pending claims, referral attribution, leaderboard rows/materialized views, disputes and audit references are retained, anonymized or removed. Ensure account deletion cannot leave a claimable session or reward worker able to credit a deleted account.
- Suspension and pending deletion must block Mine session start, claim, check-in, task qualification and referral reward settlement consistently. Expired suspension handling currently mutates the User record during authentication; Mine must rely on the authoritative authenticated account state and re-check eligibility inside critical reward transactions.

### Admin authorization and audit foundation
- `middleware/adminAuth.js` independently reloads the authenticated User's `role` from MongoDB and requires `role === "admin"`. `routes/adminCenterRoutes.js` applies `protect` and `adminAuth` to the complete admin-center router.
- `models/AdminAuditLog.js` stores actorId, action, targetType, targetId, summary, reason, metadata, IP address and user agent, with indexes for actor/action/target and creation time. `adminCenterController.js` exposes a paginated audit-log reader and user listing.
- This is a reusable authentication/audit foundation, not a Mine-specific authorization policy. The current admin gate is role-wide; no distinct Mine reviewer, reward-adjuster, fraud-reviewer or read-only permission was established in this inspection.
- Mine admin operations must use explicit action-level authorization, mandatory reason and target references, append-only audit records, and separation of duties for high-impact actions. A manual PTS correction must be a compensating ledger entry, never an edit/delete of an existing ledger row. Admin interfaces must not expose private referral or event evidence beyond the reviewer's need.

### Required Mine lifecycle and admin tests
1. Test that suspended, pending-deletion, deleted and otherwise ineligible accounts cannot start or claim sessions or receive asynchronous XP/referral credits.
2. Race a deletion request/cancellation against session start, claim and reward settlement; assert no post-deletion credit and no partially committed session/ledger state.
3. Test deletion-worker retries and duplicate worker execution against a transaction-capable isolated database. Add a distributed lease or another proven cross-instance coordination mechanism before Mine cleanup is integrated if multiple workers can run concurrently.
4. Define and test Mine record retention/anonymization, referral attribution cleanup, leaderboard exclusion, pending reward cancellation/settlement and support-dispute handling during deletion.
5. Define granular Mine admin capabilities and test denial by default, reason requirements, actor/target attribution, immutable audit history, compensating adjustments and separation of duties.
6. Confirm audit metadata is bounded and excludes passwords, tokens, raw private messages, phone/email values and unnecessary sensitive event payloads.

### Readiness conclusion
The existing authentication and account-deletion flows provide useful lifecycle signals, and the admin center provides a role check plus a generic audit-log model. Neither is sufficient by itself to guarantee Mine's lifecycle correctness or administrative governance. Mine-specific rules and tests remain required. No runtime code was changed by this audit.
