# 2Chat Mine — System Specification & Implementation Plan

**Status:** Draft for product review  
**Repository:** `sunusimusa/2chat`  
**Branch:** `docs/2chat-mine-system-spec`  
**Scope of this change:** Documentation only. No application code, database schema, deployment, release build, or merge is included.

## 1. Product goal

2Chat Mine is an engagement and reward-points area inside 2Chat. It should reproduce the supplied 2Chat Mine reference image as closely as practical: a polished dark navy/blue/purple mining interface, a mine scene with a 2Chat crystal and pickaxe, a prominent circular mining control, points and rate summary, daily check-in and streak, plus a companion content area for boosters, tasks, leaderboard, and a future 2Chat Coin information panel.

**This is not proof-of-work cryptocurrency mining.** The app does not use a user's phone CPU/GPU to mine a blockchain. Mining is a server-accounted in-app points session.

## 2. Reference design and fidelity requirements

Treat the user-supplied reference image as the visual source of truth for layout, hierarchy, color direction, and component style.

### Main Mine dashboard (left screen in reference)

1. Top app bar: back control, centered “2Chat Mine” title, help/information control.
2. Brand hero: 2Chat mark, “2Chat Mine”, and “Mine • Earn • Grow”.
3. Main illustration: mine tunnel, glowing 2Chat crystal/coin, pickaxe, cart and blue crystals. Use a suitable original/licensed asset; do not use an unlicensed image.
4. Summary strip: total Mine Points and current Mining Rate.
5. Large circular mining action with pickaxe icon and state-aware label:
   - Ready to mine / Start Mining
   - Mining in progress with remaining time
   - Session completed / Claim Points
   - Claim processing / claimed feedback
6. Daily Check-in card showing reward and completion state.
7. Streak card with day-by-day progress and reward indication.
8. Bottom navigation consistent with the screenshot: Home, Earn, Mine (selected), Tasks, Wallet.

### Companion content area (right screen in reference)

1. Mining Boosters cards (x2, x3, x5 concepts with durations).
2. Daily Tasks list with reward labels and “See All”.
3. Mine Leaderboard preview with top positions, profile images/names and points.
4. 2Chat Coin “Coming Soon” panel with “Learn More”.

On narrow Android screens, these areas must be implemented as a responsive single-page vertical layout or tabs/sections. Do not force a two-phone-width layout onto one device. Preserve the screenshot's component order and visual identity.

### Important reference-image mismatch

The supplied image says “24-hour mining session”. The explicitly agreed product rule in this conversation is **six (6) hours**. Implementation must use six hours, not the image's 24-hour text.

## 3. Confirmed product rules

- A mining session lasts **6 hours**.
- The user must explicitly press **Claim Points** after the session ends.
- A new session cannot start until the previous session has been successfully claimed.
- Mining continues according to server time if the user closes the app, loses connection, or switches screens.
- The user progresses through **10 levels, Beginner to Legend**.
- Level progression is earned through genuine 2Chat usage and completion of eligible tasks, not merely by accumulating Mine Points.
- **Level 1 — Beginner has a confirmed base mining rate of 2 PTS/hr.** A full six-hour session therefore earns **12 Mine Points** before any separately approved task rewards or booster effects.
- The 2 PTS/hr rate is a base rate. It must be snapshotted on the server when a session starts so later level/rate changes cannot rewrite an already-running session.
- Daily Check-in is integrated into the Mine experience.
- Genuine use of 2Chat, watching Shorts, and other community activities can qualify for extra points, subject to server verification and caps.
- Mine Points must remain separate from existing Earn points, Wallet coins, and any future 2Chat Coin until an independently approved conversion policy exists.
- The user wants the UI to follow the supplied reference image closely.
- No 2Chat Coin trading, transfer, cash-out, or guaranteed value is part of the initial Mine release.

## 4. Mining session lifecycle

Recommended server-owned states:

- `READY`: no unclaimed session; user may start.
- `ACTIVE`: a session is running and its end time is in the future.
- `CLAIMABLE`: six hours have elapsed; the user must claim.
- `CLAIMED`: points were credited once; the next session may start.
- `CANCELLED` or `EXPIRED`: only if a future policy explicitly introduces these states. Do not silently discard earned points.

### Required behavior

1. Start endpoint creates a session using server time, records `startedAt` and `endsAt = startedAt + 6 hours`, and snapshots the user's applicable level, base rate, and any valid booster policy.
2. During an active session, the UI displays a server-derived countdown. Client countdown is presentation only.
3. At or after `endsAt`, the session becomes claimable. No points are credited merely because the client timer reached zero.
4. Claim endpoint calculates the eligible amount from the persisted session snapshot and applicable approved rules. At the confirmed Beginner base rate, the six-hour base claim is exactly **12 PTS** before separately earned task rewards or approved booster effects. The claim is recorded as one immutable ledger credit in a database transaction or equivalent atomic/idempotent operation.
5. Repeated or concurrent claim requests must never credit twice. A unique claim/session idempotency constraint is required.
6. Only after the claim is committed may the UI offer a new session.
7. If a user is offline at session end, the session remains claimable when they reconnect.
8. The backend must enforce ownership and reject another user's session ID.

## 5. Ten-level progression

Proposed level names:

| Level | Name | Base rate | Base PTS per 6-hour session |
|---:|---|---:|---:|
| 1 | Beginner | **2.0 PTS/hr** | **12 PTS** |
| 2 | Novice | **2.5 PTS/hr** | **15 PTS** |
| 3 | Bronze | **3.0 PTS/hr** | **18 PTS** |
| 4 | Silver | **3.5 PTS/hr** | **21 PTS** |
| 5 | Gold | **4.0 PTS/hr** | **24 PTS** |
| 6 | Platinum | **4.5 PTS/hr** | **27 PTS** |
| 7 | Diamond | **5.0 PTS/hr** | **30 PTS** |
| 8 | Master | **5.5 PTS/hr** | **33 PTS** |
| 9 | Champion | **6.0 PTS/hr** | **36 PTS** |
| 10 | Legend | **6.5 PTS/hr** | **39 PTS** |

The rate schedule uses a fixed +0.5 PTS/hr increase per level. A full six-hour session therefore produces whole-number base claims at every level. Legend earns 3.25 times the Beginner session base reward, rather than an aggressive multi-fold jump. These are the proposed product rates for the Mine specification; task rewards and any future booster effects remain separate and must not be silently folded into this table.

### Level qualification

Level XP/progress must be calculated from verified engagement events and eligible task completions. Mine Points balance must not itself determine level. This prevents users from buying or transferring points to skip engagement progression.

Candidate qualifying activity:
- Daily Check-in (one valid event per Nigeria calendar day).
- Genuine use of chat, with safeguards against self-messaging and artificial message spam.
- Valid Shorts viewing events, with minimum view-duration/visibility and anti-replay checks.
- Publishing eligible Posts or Shorts that pass the applicable moderation state.
- Following a Page, commenting, or sharing only where the action is genuine, permitted, and not repeatedly reversible/abused.
- Other explicitly configured community tasks.

### Proposed cumulative XP thresholds

XP is a separate progression metric. The following thresholds are cumulative lifetime XP, not Mine Points:

| Level reached | Name | Cumulative XP required |
|---:|---|---:|
| 1 | Beginner | 0 XP |
| 2 | Novice | 100 XP |
| 3 | Bronze | 250 XP |
| 4 | Silver | 450 XP |
| 5 | Gold | 700 XP |
| 6 | Platinum | 1,000 XP |
| 7 | Diamond | 1,400 XP |
| 8 | Master | 1,900 XP |
| 9 | Champion | 2,500 XP |
| 10 | Legend | 3,200 XP |

XP thresholds are intentionally cumulative and progressively farther apart. XP must never be purchasable, transferable, or awarded merely for holding or claiming Mine Points. Level promotion is permanent in the initial model; no seasonal reset or demotion is included.

### Proposed activity XP policy

The following is a conservative starting policy for product review, not a production activation of rewards:

| Verified activity | Proposed XP | Qualification and cap |
|---|---:|---|
| Daily Mine check-in | 3 XP | Once per Africa/Lagos calendar day |
| Meaningful chat activity | 5 XP | Once per day; server-detected legitimate conversation activity, with spam/self-message exclusions |
| Eligible Shorts viewing | 2 XP | Per qualifying video; maximum 3 videos / 6 XP per day |
| Approved original post | 5 XP | Maximum 1 qualifying post per day; moderation and duplicate-content checks |
| Quality comment | 1 XP | Maximum 3 qualifying comments / 3 XP per day; spam and deleted/rejected comments excluded |
| Eligible community task | 2–5 XP | Reward defined per task; task-specific cap and idempotency required |

**Global XP cap: 20 XP per account per Africa/Lagos calendar day**, across all sources. When the cap is reached, further qualifying actions may still work normally in 2Chat but award no additional Mine XP that day. The backend must enforce the cap atomically to prevent concurrent requests from exceeding it.

These values are proposals for balancing and testing. They do not authorize Mine Points credits. XP awards and Mine Points rewards must use separate fields/ledger records and separate policy versions.

### Rate policy and remaining decisions

The proposed base rate schedule is 2.0–6.5 PTS/hr, increasing by 0.5 PTS/hr per level. Rates are stored as server-controlled policy values and snapshotted when a session starts. Do not accept a rate or level from the client. The six-hour base claim is calculated from the snapshotted hourly rate; task rewards and approved booster effects are separate ledger entries or separately itemized claim components.

The XP thresholds and activity awards above are proposed for review. Task reward amounts in Mine Points, daily Mine Points task caps, streak rewards, and total Mine Points issuance limits remain to be finalized. The rate schedule alone does not authorize any task or booster reward. All rate displays and APIs must consistently use PTS/hr.

For the initial design, show a configurable Mining Rate in **PTS/hr**. Level promotion should be monotonic unless a later, explicit seasonal reset policy is approved.

## 6. Daily Check-in and streak

### Daily check-in policy

- Use the `Africa/Lagos` calendar day for the Nigerian pilot.
- One check-in per account per local calendar day; the server determines the day boundary.
- Check-in is an explicit user action. A page view or opening the Mine screen is not a check-in.
- A successful check-in grants the proposed **3 Mine XP**, subject to the global 20 XP daily cap.
- The initial policy grants **0 Mine Points** for check-in. Any future PTS reward requires a separately approved amount and MineLedger entry; do not infer a PTS reward from the XP award.
- Use a unique idempotency key based on account and Lagos calendar date. Repeated requests return the original result without a second credit.
- Existing Earn check-in and Mine check-in must not call each other's credit functions. One UI action may be shared only after an explicit cross-product policy is approved; until then, Mine check-in is its own event and XP award.

### Streak policy

- A streak is the number of consecutive Lagos calendar dates with a successful Mine check-in.
- First check-in starts a streak at Day 1. A check-in on the next consecutive date increments it by one.
- Missing a full calendar date resets the current streak to zero; the next successful check-in starts again at Day 1.
- Multiple check-ins on the same date do not increase the streak.
- Store check-in events as the source of truth; never calculate streak from client storage or device time.
- Show milestone progress at Days 3, 7, 14, and 30.
- Milestone display is initially cosmetic: **no extra XP or PTS is awarded** for reaching a milestone. This avoids bypassing the global XP cap and prevents unapproved PTS issuance.
- If a future streak reward is approved, it must be granted once per milestone per account, be idempotent, and have a documented reset/re-qualification policy.

## 7. Tasks and reward qualification

### Initial task catalogue

Tasks are engagement prompts, not guaranteed PTS payouts. The following XP values are proposed and count toward the 20 XP daily global cap:

| Task | Proposed XP | Qualification | Daily cap |
|---|---:|---|---:|
| Watch eligible Shorts | 2 XP per video | Server-verified visible watch meeting minimum duration; replay excluded | 3 videos / 6 XP |
| Publish an original post | 5 XP | Post remains approved and passes duplicate/spam checks | 1 post / 5 XP |
| Write a quality comment | 1 XP | Comment passes spam/moderation checks and is not self-engagement | 3 comments / 3 XP |
| Complete a community task | 2–5 XP | Task-specific server rule and evidence | Per-task configured |
| Follow an eligible Page | 0 XP initially | Follow is real and not immediately reversed; reserve for future policy | 1 first-time event |

The table is an XP proposal only. **No task in this initial catalogue grants Mine Points.** The reference image's +15/+10/+20 PTS labels are visual examples and are not production rewards.

### Qualification and anti-abuse rules

- The server must derive eligibility from trusted 2Chat events; never trust a client-submitted completion flag, watch duration, XP amount, or PTS amount.
- Store user ID, task ID, source object ID, event timestamp, policy version, and idempotency key for every award.
- One source event may satisfy a task only once per user, unless a task explicitly defines a repeat window.
- Exclude self-messaging, self-follow loops, repeated shares to the same destination, copied/spam comments, replayed views, and deleted/rejected content.
- Enforce per-task caps and the global 20 XP daily cap atomically in the database.
- A task card must state its criteria, XP amount, and remaining daily eligibility before the user acts.
- If moderation later rejects qualifying content, reverse the related XP through an auditable compensating entry; do not silently edit history.
- If the user reaches the daily XP cap, normal 2Chat actions remain available but no further Mine XP is awarded that day.

### Task lifecycle

Use server-owned states: `AVAILABLE`, `IN_PROGRESS`, `COMPLETED`, `REWARDED`, and `REJECTED`. The server determines transitions. Client UI state is informational and must reconcile with the next summary/tasks response.

## 8. Mining Boosters

### Initial release policy

- Show the booster section to preserve the reference design, but all booster cards are informational and visibly marked **Coming Soon**.
- No paid, earned, gifted, or promotional multiplier is active in the initial release.
- No booster affects XP, level qualification, session duration, or leaderboard ranking.
- The reference concepts (x2 for 24 hours, x3 for 3 days, x5 for 7 days) are not enabled values and must not appear as purchasable offers.

### Future booster rules (only after separate approval)

- A booster is bound to one account and has a server-issued ID, start time, expiry time, source, and policy version.
- Only one booster may be active at a time; no stacking. If multiple eligible boosters exist, the server applies the single highest approved multiplier.
- Booster duration is real elapsed time, not paused by closing the app or being offline.
- The session start endpoint snapshots the eligible multiplier and its expiry status. A booster expiring mid-session does not change that session's snapshot.
- A booster cannot extend a six-hour session or bypass the claim-before-restart rule.
- Any paid booster requires a separately approved pricing/refund policy, verified payment webhook, fraud controls, issuance ceiling, and legal review. No client-side payment-success flag can activate a booster.

## 9. Mine Points ledger, issuance controls and balance

Create a dedicated Mine ledger; do not reuse or mix the existing EarnLedger or Wallet balance.

### Ledger invariants

- Append-only entries for mining claims, any future approved task/check-in rewards, approved adjustments, and compensating reversals.
- Every credit/debit has a unique idempotency key, user ID, source type/source ID, amount, unit (PTS), policy version, server timestamp, and actor where applicable.
- Never edit or delete a posted ledger entry. Correct mistakes with a linked compensating entry.
- No client-side balance writes. The API accepts no client-supplied amount, rate, multiplier, or balance.
- Use a MongoDB transaction where supported, or a carefully designed atomic conditional write and unique index to ensure the ledger credit and balance projection cannot diverge.
- Balance projection is rebuildable from the ledger and must be reconciled periodically.
- Admin adjustments require least-privilege authorization, mandatory reason, audit record, and dual approval for high-impact changes.
- History endpoints must be user-scoped and paginated with bounded page size.

### Issuance and economic safety controls

- Initial Mine PTS issuance comes only from the six-hour session base claim using the server-snapshotted level rate. Current task/check-in/streak XP awards do not issue PTS.
- Calculate a user's session base claim as hourlyRateSnapshot multiplied by six hours; never trust client arithmetic.
- Configure global and per-account issuance monitoring before public activation. Alert on abnormal growth, unusual account clusters, repeated device/IP patterns where lawfully available, and unexpected ledger deltas.
- Add a kill switch to pause new session starts and/or claims during an incident. Do not silently erase already-earned valid claims; any exceptional hold requires a documented, reviewable policy.
- Publish no cash value, redemption promise, transferability, or token-conversion claim for Mine PTS.
- Because no funded redemption or conversion exists, do not invent a numeric lifetime issuance ceiling yet. Before enabling public rewards, run a supply simulation using expected active users, session frequency, level distribution, abuse assumptions, and retention scenarios; then approve a monitored issuance budget and alert thresholds.

Mine Points remain separate from Earn points, Wallet coins, and any future 2Chat Coin.

## 10. Mine Leaderboard

### Ranking policy

- Use a weekly leaderboard based on **eligible Mine PTS credited during the current leaderboard week**, not lifetime balance and not XP.
- Week boundary: Monday 00:00:00 through the following Monday 00:00:00 in `Africa/Lagos`.
- Only finalized, non-reversed Mine ledger credits count. Pending claims and reversed/adjusted-out credits do not count.
- Tie-breakers, in order: higher eligible weekly PTS, earlier timestamp at which that score was reached, then stable non-sensitive account ID ordering.
- Reset the weekly ranking window at the boundary; lifetime ledger history and account balance remain unchanged.
- Exclude suspended/deleted accounts and entries under a fraud review. Reinstatement must be auditable.

### Privacy and anti-abuse

- Display only a user's chosen public display name and public avatar, subject to profile visibility settings.
- Never expose email, phone, private identifiers, or private account details.
- Respect blocks and privacy settings; do not show a blocked account's profile details to the blocking user.
- Detect coordinated farming, self-referrals, repeated low-quality engagement, and abnormal earning velocity. Do not automatically confiscate valid balances solely from an unreviewed risk score.
- Provide a review/appeal path for leaderboard disqualification or reward holds.
- Use deterministic server-side ranking and pagination; do not trust client-submitted scores.
## 11. 2Chat Coin — future-only scope

The panel may show “Coming Soon” and explain that 2Chat Coin is a future concept. It must not imply that current Mine Points already represent a token, have a market price, can be withdrawn, or will definitely convert.

Before any coin or trading feature:
- Approve tokenomics, supply, issuance, allocation, eligibility, and vesting.
- Define legal entity, jurisdictional obligations, user disclosures, AML/KYC and sanctions requirements where applicable.
- Define custody, key management, wallet security, transaction monitoring, incident response, and independent security review.
- Define exchange/trading venue, liquidity, market integrity, and consumer-risk disclosures.
- Obtain qualified legal and financial/compliance review for target markets.
- Publish an explicit conversion policy only if it is funded, audited, technically safe, and legally cleared.

No promise of listing, price, profit, redemption, or future conversion is permitted in Mine UI.

## 12. Backend and integration plan

The repository already contains an Earn pilot with a dedicated EarnLedger, daily check-in, automatic community task sync, and server-side Nigeria-day handling. Mine should reuse proven patterns (authentication, validation, idempotency, server-time accounting, tests) but keep its own domain models and ledger.

Proposed components (names are provisional and must be reconciled with repository conventions):
- `MineSession`: session owner, state, start/end, rate snapshot, booster snapshot, claimed timestamp.
- `MineLedger`: append-only Mine Points transactions and unique idempotency key.
- `MineProgress`: current level, verified XP/activity counters, progress version.
- `MineTaskDefinition` / configuration: task rules, caps, rewards, active window.
- Optional aggregate/cache for balance and leaderboard, rebuildable from source-of-truth records.

Proposed authenticated API surface (final routes subject to existing router conventions):
- `GET /api/mine/summary`
- `POST /api/mine/session/start`
- `POST /api/mine/session/claim`
- `GET /api/mine/tasks`
- `POST /api/mine/tasks/sync` (server evaluates eligible events; client does not assert completion)
- `POST /api/mine/check-in`
- `GET /api/mine/history`
- `GET /api/mine/leaderboard`

Use server-side authorization, input validation, rate limiting, database indexes, bounded pagination, and consistent error responses. Avoid a client-controlled points amount, level, rate, end time, or multiplier.

### Data model constraints and indexes

The following is a logical contract; final field names and schema conventions must be checked against the repository before coding.

**MineSession**
- Required fields: `userId`, `status`, `startedAt`, `endsAt`, `durationSeconds`, `levelSnapshot`, `hourlyRateSnapshot`, `policyVersion`, `claimableAt`, `claimedAt`, and timestamps.
- Optional booster snapshot fields remain null/absent in the initial release because boosters are disabled.
- Enforce at most one session in `ACTIVE` or `CLAIMABLE` state per user with a database-supported uniqueness strategy. If the database/index design cannot express a partial unique constraint safely, use a dedicated per-user session guard/atomic lock and test it under concurrency.
- Index `userId + status`, `userId + startedAt`, and `endsAt + status` according to actual query plans.

**MineLedger**
- Required fields: `userId`, `entryType`, `amount`, `unit` (always `PTS`), `sourceType`, `sourceId`, `idempotencyKey`, `policyVersion`, `createdAt`, and optional `reversalOf` / `metadata`.
- Unique index on `idempotencyKey`; use a compound unique key if the repository's tenancy model requires it.
- Index `userId + createdAt` for history and `createdAt + entryType` for operational reconciliation.
- Amount must be a validated finite decimal with a documented precision; reject NaN, Infinity, negative credits, and unexpected units.

**MineProgress**
- Required fields: `userId`, `currentLevel`, `lifetimeXp`, `xpPolicyVersion`, `updatedAt`.
- Unique index on `userId`. XP changes must be atomic and bounded by the 20 XP daily cap.
- Level is derived from cumulative XP thresholds; if cached, it must be recomputable from the source-of-truth XP events.

**MineCheckIn**
- Required fields: `userId`, `localDate` (YYYY-MM-DD in Africa/Lagos), `checkedInAt`, `xpAwarded`, `policyVersion`.
- Unique compound index on `userId + localDate` to prevent duplicate daily check-ins.

**MineXpEvent**
- Required fields: `userId`, `eventType`, `sourceId`, `xpAwarded`, `localDate`, `idempotencyKey`, `policyVersion`, `createdAt`.
- Unique idempotency key; index `userId + localDate` for daily cap enforcement and `userId + createdAt` for audit/history.
- Store enough source metadata to re-evaluate eligibility without retaining unnecessary personal data.

### API contract and error behavior

All endpoints require the existing authenticated-user middleware. The authenticated identity is taken from the server session/token, never from a body-supplied `userId`.

| Endpoint | Request | Success response (logical shape) |
|---|---|---|
| `GET /api/mine/summary` | None | `{ balancePts, level, lifetimeXp, ratePerHour, session, checkIn, streak }` |
| `POST /api/mine/session/start` | Empty body | `{ sessionId, status, startedAt, endsAt, ratePerHour, levelSnapshot }` |
| `POST /api/mine/session/claim` | `{ sessionId }` | `{ sessionId, status: "CLAIMED", creditedPts, balancePts }` |
| `GET /api/mine/tasks` | Optional bounded pagination | `{ tasks, nextCursor }` |
| `POST /api/mine/tasks/sync` | Optional cursor/event references only | `{ evaluated, newlyAwardedXp, dailyXpRemaining }` |
| `POST /api/mine/check-in` | Empty body | `{ checkedIn, xpAwarded, streakDays, dailyXpRemaining }` |
| `GET /api/mine/history` | Bounded cursor/limit | `{ entries, nextCursor }` |
| `GET /api/mine/leaderboard` | Bounded cursor/limit | `{ weekStartsAt, weekEndsAt, entries, nextCursor }` |

The shapes above are logical examples, not a requirement to expose internal MongoDB documents. Responses must omit private/internal identifiers and must not return other users' private data.

Use consistent status/error codes:
- `401`: unauthenticated.
- `403`: authenticated but not permitted.
- `404`: session/resource not found or not owned by caller (avoid confirming another user's resource exists).
- `409`: conflicting state, such as an active/unclaimed session or a claim attempted too early.
- `422`: invalid request or policy-ineligible action.
- `429`: rate limit exceeded.
- `503`: Mine temporarily paused by the operational kill switch.

Errors must be stable machine-readable codes plus safe user-facing messages. Never return stack traces, database errors, secrets, or risk-scoring internals.

### Session and claim transaction sequence

1. Start: authenticate; atomically acquire the per-user active-session guard; reject if an active or claimable session exists; load server-side progress/policy; create a six-hour session with immutable level/rate/policy snapshots; release/expire the guard safely if creation fails.
2. Claim: authenticate and load the session by both session ID and authenticated user ID; verify server time is at or after `endsAt`; conditionally transition only `CLAIMABLE` (or due `ACTIVE`) to `CLAIMED`; insert the unique ledger credit using the session-derived amount; update the balance projection in the same transaction where supported.
3. If a transaction fails, no partial claim may be visible. If a duplicate request arrives after success, return the already committed claim result without a second ledger entry.
4. The next session is allowed only after the previous claim transaction has committed successfully.

## 13. UI implementation requirements

- Match the supplied reference's dark navy background, blue/purple gradients, cyan highlights, rounded cards, glowing mining ring, icons, spacing, and visual hierarchy.
- Preserve existing 2Chat navigation and responsive behavior.
- Build accessible labels and adequate contrast; do not rely on color alone for session state.
- Use real user data for points, rate, level, tasks, streak, and leaderboard; never ship screenshot sample names or balances as live data.
- Include loading, empty, offline, error, completed, and claim-processing states.
- Add reduced-motion support and avoid excessive continuous glow/animation that drains battery.
- Keep the large mine illustration optimized for Android network and memory constraints.
- The 6-hour session rule overrides the 24-hour copy shown in the reference image.

## 14. Implementation phases

1. **Repository audit:** inspect current navigation, auth middleware, Earn integration, Wallet boundaries, existing models, UI conventions, test scripts, and current open branches/PRs.
2. **Policy finalization:** approve PTS/hr rate schedule, ten level thresholds, task rewards/caps, streak policy, check-in interaction, leaderboard metric, and booster availability.
3. **Backend foundation:** Mine models, indexes, policy config, session state machine, idempotent claim, ledger, and summary APIs.
4. **Engagement qualification:** check-in, task verification, XP/level progression, anti-abuse and moderation integration.
5. **Frontend:** reproduce reference UI responsively and connect only to authenticated backend APIs.
6. **Leaderboard and future panels:** leaderboard plus disabled booster/2Chat Coin panels as approved.
7. **Testing and security:** unit, integration, concurrency/idempotency, authorization, abuse, regression, and Android device tests.
8. **Review:** open a separate PR, review the diff and CI, resolve findings, and wait for explicit approval before merge.

## 15. Acceptance criteria

- A user can have at most one active or unclaimed session.
- Session duration is exactly six hours according to server timestamps.
- No claim before session completion; no new session before a successful claim.
- Repeated/concurrent claims credit at most once.
- Client clock changes do not alter session duration or reward.
- Users cannot claim, inspect, or mutate another user's session/ledger.
- Level is derived from verified activity/task progress and not points balance.
- Level progression is monotonic and correctly handles threshold boundaries.
- Task rewards obey server-side qualification, caps, moderation, and idempotency.
- Mine balance is separate from Earn and Wallet.
- Leaderboard uses the documented time window and privacy-safe data.
- The interface matches the supplied reference layout and adapts to Android screen sizes.
- Boosters and Coin remain disabled/informational until their separate policies are approved.
- Existing Earn, Wallet, chat, Shorts, and navigation tests remain green.
- No release AAB/APK or production deployment is performed as part of this phase.

## 17. Security and test matrix

Before implementation is considered complete, automated tests must cover at least:

### Session lifecycle and concurrency
- Start two sessions concurrently for one user; exactly one succeeds.
- Start while an earlier session is ACTIVE or CLAIMABLE; reject without creating a second session.
- Attempt claim one millisecond before `endsAt`; reject with no ledger credit.
- Claim at/after `endsAt`; credit exactly the snapshotted hourly rate multiplied by six.
- Change the user's level after session start; existing session reward remains unchanged.
- Retry the same claim repeatedly and concurrently; exactly one MineLedger credit exists.
- Simulate transaction failure between state transition, ledger insert, and balance update; assert no partial financial state.
- Change client clock/timezone; server result remains unchanged.

### Authorization and input validation
- User A cannot read, start, claim, or mutate User B's session, progress, ledger, or task state.
- Ignore/reject client-supplied userId, points, XP, level, rate, duration, multiplier, end time, or leaderboard score.
- Reject malformed IDs, invalid pagination, oversized payloads, NaN/Infinity, and unexpected units.
- Verify unauthenticated requests are rejected and sensitive internals are not returned.

### XP, check-in and task abuse
- Two check-ins on the same Lagos date produce one event and one XP award.
- Test check-in immediately around Lagos midnight and UTC date changes.
- Parallel XP awards cannot exceed the 20 XP daily cap.
- One source event cannot award XP twice.
- Replayed Shorts, self-actions, spam comments, rejected content, and duplicate posts do not qualify.
- XP reversal and re-evaluation preserve an auditable history and cannot create negative or duplicated awards.

### Ledger, leaderboard and regression
- Ledger idempotency unique index prevents duplicate credits.
- Balance projection reconciles exactly to ledger totals after replay/rebuild.
- Reversal removes the original credit from weekly leaderboard scoring without deleting history.
- Week boundary and tie-break ordering are deterministic in Africa/Lagos.
- Privacy, blocks, suspended/deleted accounts, and pagination are enforced.
- Existing Earn, Wallet, authentication, chat, Shorts, and navigation test suites remain green.

No public activation until critical tests, security review, operational monitoring, and issuance simulation pass.

## 18. Decisions still required before production implementation

1. Approve or revise the proposed cumulative XP thresholds and activity XP awards/caps.
2. Final Mine PTS task rewards (currently none), if any, and their daily/weekly caps.
3. Approve an issuance budget and alert thresholds after a supply simulation; do not invent a fixed lifetime ceiling before modeling expected usage.
4. Decide whether leaderboard disqualification/reward holds need an in-app appeal workflow and define review ownership.
5. Confirm the final API/model names after comparing them with the live repository conventions.

The following are already specified for the initial model and should not be reopened without an explicit product change: six-hour sessions; Beginner 2 PTS/hr and the proposed 2.0–6.5 PTS/hr progression; XP-based permanent levels; 20 XP daily cap; Lagos-day check-in and streak rules; no initial task/check-in/streak PTS payouts; weekly PTS leaderboard; boosters disabled; and separation from Earn/Wallet.

Until remaining decisions are approved, all proposed XP awards/thresholds and future task rewards remain policy-controlled and are not production promises.


## 19. Mine Referral Program — proposed initial policy

### Purpose and reward boundary

The Mine referral program is intended to reward genuine community growth, not account creation volume. Referral rewards contribute **Mine XP only** toward level progression. They do not grant Mine PTS, Earn points, Wallet coins, boosters, or 2Chat Coin. This keeps referral acquisition from directly inflating the Mine PTS supply or weekly PTS leaderboard.

All values in this section are a product proposal and must be explicitly approved before implementation or public communication.

### Proposed reward

- Referrer: **10 Mine XP** for each successfully qualified referred account.
- Referred user: **5 Mine XP** once, after meeting the same qualification milestone.
- Maximum: **5 qualified referrals per referrer per Africa/Lagos calendar month** in the initial release.
- The existing global **20 XP per account per Africa/Lagos day** cap applies to referral XP as well. If the cap is already reached, the reward remains pending and is retried/settled on a later eligible day; it must never be silently discarded or bypass the cap.
- No multi-level/downline rewards. Only the direct referrer recorded at signup can qualify.
- No retroactive referral attribution after signup in the initial release.

### Attribution and qualification

1. Each eligible account receives a server-generated, non-guessable referral code. A user may share a referral link or enter a code during registration.
2. Attribution is accepted only during the new account's registration flow and is immutable after successful account creation. A code cannot overwrite an existing attribution.
3. The referred account must be genuinely new, not a pre-existing account, deleted/recreated account, or account already attributed to another referrer.
4. Proposed qualification milestone: within 14 calendar days of registration, the referred account must complete the required profile fields and show meaningful activity on at least **3 distinct Africa/Lagos calendar days**. Activity must be sourced from trusted server records; merely opening the app, sending spam, repeatedly viewing the same item, or interacting with one's own accounts does not qualify.
5. The exact profile fields and eligible activity event types must be confirmed against the live registration/profile and moderation implementation before coding. Do not make OTP/phone verification a new prerequisite unless the product separately enables that verification flow for all users.
6. When qualification succeeds, create one immutable qualification record and award each party independently through the Mine XP event/ledger mechanism. The referred user's reward must not depend on whether the referrer has already reached the daily XP cap, and vice versa.

### Abuse prevention and review

- Enforce one attribution per referred account, one qualification per referred account, and one reward per recipient/referral pair with database unique indexes and deterministic idempotency keys.
- Reject self-referrals and obvious circular or duplicate attribution. Do not rely on IP address alone to reject a referral; shared households and networks can be legitimate. Use device/network signals only as risk indicators where lawfully available and proportionate.
- Detect referral clusters, repeated device fingerprints, suspicious signup bursts, reciprocal account rings, disposable identities where detectable, and low-quality activity patterns.
- Do not automatically confiscate previously earned valid XP solely because a heuristic risk score is high. Put suspicious referrals into a review/hold state with an audit trail and a defined appeal owner before public launch.
- Referral codes must not reveal internal user IDs, email addresses, or phone numbers. Apply rate limits to code lookup and registration attempts.
- Never expose the referred user's private activity details to the referrer. Show only safe statuses such as Pending, Qualified, Reward credited, or Under review.
- No paid referral purchases, cash payouts, guaranteed income claims, or public promises of future token conversion.

### Proposed data and API design

Logical model names are provisional and must be reconciled with repository conventions:
- MineReferralCode: owner user ID, code hash/value, status, created/rotated timestamps. Prefer storing a hash if code lookup design permits it; enforce unique normalized code.
- MineReferralAttribution: referred user ID (unique), referrer user ID, attribution time, source, policy version, qualification status, and review metadata.
- MineReferralReward: referral attribution ID, recipient user ID, reward type, XP amount, state, idempotency key, credited XP event reference, and timestamps. Unique constraint on attribution + recipient + reward type.

Potential authenticated endpoints:
- GET /api/mine/referrals — own referral code, share URL, aggregate counts, and privacy-safe statuses.
- POST /api/mine/referrals/validate — validate a code during registration; must not reveal whether a specific person owns an account.
- Registration integration records attribution atomically with account creation; it is not a client-callable post-registration mutation.
- Internal/server-side qualification processing evaluates trusted events and writes idempotent XP rewards. Do not provide a public endpoint where the client can claim a referral as completed.

Referral XP must use the same XP policy, daily cap enforcement, audit history, and reversal mechanism as other Mine XP events. It must never write to MineLedger because that ledger represents Mine PTS, not XP.

### Referral UI requirements

- Add a dedicated Referral card/section within Mine showing the user's code, share action, qualified count, monthly cap progress, and a short explanation of the qualification milestone.
- Show a privacy-safe referral list with status only; do not reveal invitees' private activity or contact details.
- Clearly distinguish pending referrals from qualified referrals and credited XP. Do not display projected XP as already earned.
- Explain the 14-day qualification window and monthly cap before the user shares the link.
- Include loading, empty, copied/shared, network error, under-review, and reward-pending states. Copy/share controls must use the actual server-issued referral URL/code.

### Referral acceptance tests

- A referral code is accepted only for a new account during registration and attribution cannot be changed afterward.
- Existing accounts, self-referrals, duplicate attribution, and repeated qualification attempts cannot generate rewards.
- A referred user who does not meet the milestone within 14 days receives no referral XP.
- Qualification is based on server-verified events across three distinct Lagos dates, not client flags or repeated actions on one date.
- The monthly five-referral cap is enforced atomically under concurrent qualification requests.
- Referrer and invitee XP rewards are independently idempotent and respect each recipient's 20 XP daily cap.
- Daily-cap overflow remains pending and can be credited later without duplication or loss.
- Referral XP never changes Mine PTS balance, Mine PTS leaderboard score, Earn points, Wallet, or booster state.
- Abuse holds, moderator decisions, reversals, and appeals are auditable.
- Referral endpoints disclose no private user data and are protected by appropriate authentication/rate limits.

### Repository-grounded registration and activity constraints (verified 2027-01-01)

The following findings were checked against the current `main` branch source and are constraints for the future Mine implementation:

- `controllers/authController.js` already accepts an optional `referralCode` during registration, normalizes it to uppercase, validates its eight-character hexadecimal format, resolves the referrer, and stores `referredBy` on the new `User` record. It also generates a unique referral code for each new user.
- The same registration flow creates a separate `Referral` document with `pending` status after the User is created. Its error is caught and logged without failing registration. Therefore, the `User.referredBy` field and `Referral` document can become inconsistent if that write fails. Mine must not assume both records always exist or award rewards from an unverified partial record. A future implementation must define one canonical attribution source and add a safe reconciliation/backfill path; it must not silently change registration's existing success semantics.
- `models/Referral.js` enforces a unique `inviteeId`, stores inviter, invitee, referral code, status (`pending`, `qualified`, `rejected`), and qualification/rejection metadata. This existing model should be evaluated for reuse before introducing a parallel MineReferralAttribution collection. Mine-specific reward records may remain separate.
- `routes/authRoutes.js` applies the shared `authLimiter` to registration and login. The registration route is `POST /register`; no new post-registration referral mutation should be introduced.
- OTP is controlled by `EMAIL_OTP_REQUIRED_ON_REGISTER === "true"`. The current default path creates the account and signs the user in without requiring email OTP; a separate future mode returns an OTP-required response. Mine referral qualification must not turn OTP into a prerequisite or modify this rollout flag.
- Registration already requires username, first name, last name, email, password, phone number and date of birth, and enforces age 18+. `User` stores these fields. The profile update controller only allows username and bio among text profile fields and explicitly rejects changing firstName/lastName. Profile completion should therefore not be used as an additional referral gate unless its exact criteria are defined using fields already guaranteed by registration.
- `models/Message.js` stores sender, receiver, text/media fields, timestamps, and delivery/seen flags. This is a possible source for a server-derived conversation activity signal, but a message record alone is not proof of meaningful human engagement. Any XP rule must exclude self-messages, empty/low-quality payloads, repeated spam, and abuse, and must be implemented with bounded per-day qualification.
- `models/ShortVideo.js` stores owner, moderation status, views, and watchTime. `routes/shortVideoRoutes.js` protects `PUT /view/:id` and `PUT /watch/:id`; the current `addView` increments a public aggregate view counter, while `addWatchTime` accepts a client-provided seconds value capped at 60. These existing counters are not sufficiently trustworthy on their own for XP or referral qualification. Mine must not award XP by reading raw view increments or client-submitted watch seconds. A separate server-validated, deduplicated watch qualification event is required before Shorts XP can be enabled.
- Shorts upload sets moderation status to pending when AI moderation is enabled, otherwise approved. Any post/Short XP rule must be tied to the final eligible moderation state and a stable content ID, not merely upload success.
- The current referral model and registration flow already exist for the broader 2Chat referral system. Mine referral rewards must be a separately governed reward programme, not a duplicate attribution mechanism and not a second welcome/referral credit hidden in existing referral logic.

**Implementation consequence:** preserve the existing registration/referral behavior, use existing attribution records only after consistency checks, and build Mine XP qualification from trusted server-side event records. Do not activate proposed referral XP until attribution reconciliation, event trustworthiness, concurrency, and abuse review are implemented and tested.

### Decisions required before implementation

1. Approve or revise the proposed **10 XP referrer / 5 XP invitee** reward.
2. Approve or revise the **5 qualified referrals per referrer per Lagos month** cap.
3. Approve or revise the **14-day / profile completion / 3 distinct active days** qualification milestone after confirming available trusted activity events.
4. Assign an owner and workflow for fraud review and appeals.
5. Confirm registration can safely accept referral attribution without weakening current account security or creating an OTP requirement that is not currently enabled.

Until these decisions are approved, referral rewards are proposal-only and must not be enabled or advertised as active.

## 20. Operational reliability, lifecycle and production controls

This section defines mandatory engineering behavior. It does not approve proposal-only reward amounts or activate Mine in production.

### 20.1 Policy versioning and immutable session snapshots
- Every reward-affecting configuration must have a server-owned policy version and effective timestamp. Persist the policy version with every session, XP event, referral reward decision and Mine PTS ledger entry.
- A session stores immutable snapshots of the user's level, hourly rate, session duration, eligible booster multiplier (baseline one in the initial release), rounding rule and policy version at successful start.
- Changing rates, thresholds or task rules affects only events created under the new effective policy. Never recalculate already credited ledger entries from current configuration.
- Use integer smallest units for PTS/XP accounting where fractional rates are introduced; prohibit binary floating-point balance arithmetic. Define the unit scale once and convert deterministically on the server.
- Store UTC timestamps and the business date in Africa/Lagos where daily/monthly boundaries apply. Never derive authoritative windows from device clocks.

### 20.2 Session lifecycle and recovery
- The server is authoritative for session start, end and claimability. Client timers are presentation only.
- Start atomically verifies account eligibility and absence of an ACTIVE or CLAIMABLE unclaimed session, creates one session and snapshots policy. Concurrent starts resolve to one session or a stable conflict response.
- A session becomes CLAIMABLE from server time at endsAt; no client request or background job is required for time to elapse.
- Claim atomically transitions CLAIMABLE to CLAIMED and appends exactly one MineLedger credit. Repeated claims return the already-finalized result or a stable conflict without another credit.
- If a claim request times out after server commit, the client refreshes summary/history to discover the committed claim. A timeout must not be treated as proof of failure.
- If ledger write or session transition fails, the transaction rolls back both. If transactions are unavailable, do not launch until a safe alternative consistency design is proven.
- Closing the app, losing connectivity or changing devices must not interrupt a session. Reopening reconstructs state from the authenticated server summary, not local storage.
- No automatic session restart after claim in the initial release. User explicitly starts each new session.

### 20.3 Worker and event-processing reliability
- Scheduled workers for XP/referral qualification, pending reward settlement, cleanup or reconciliation must be safe to run repeatedly and on multiple instances.
- Use durable database state, unique idempotency keys, bounded retries with backoff and a terminal/dead-letter state. Never rely on an in-memory timer as the only record of a due reward.
- Workers atomically claim work using an expiring lease/lock and ownership token; a crashed worker must not permanently strand a record.
- Store nextAttemptAt, attempt count, last error category and processed timestamp for retryable jobs. Do not persist secrets or raw sensitive payloads in error text.
- Retry transient failures. Invalid policy, missing attribution, deleted account or failed eligibility moves to explicit review/rejected state rather than retrying forever.
- Reconciliation compares session state, MineLedger, MineProgress and XP/reward references. Repairs must be documented and idempotent; no silent balance rewrite.

### 20.4 Account deletion, suspension and privacy
- Suspended or pending-deletion accounts cannot start sessions, claim rewards, qualify new XP or appear on public leaderboards while restricted, consistent with existing auth/moderation policy.
- Ledger records are immutable audit records even though PTS has no cash value. Account deletion follows the platform's approved retention/privacy policy: remove or anonymize personal identifiers where required and preserve only legally/operationally necessary non-identifying audit facts.
- Deleted or deletion-pending accounts cannot regain one-time referral rewards through re-registration.
- Leaderboard display uses privacy-safe public identity fields; never expose email, phone, internal IDs, referral links or private activity details.
- Define retention for qualifying-event evidence, fraud signals, audit logs and aggregate leaderboard snapshots before launch. Collect only the minimum evidence needed.

### 20.5 Observability and alerting
Record structured metrics, without secrets or unnecessary personal data, for:
- session starts, claim attempts, successful claims, duplicate attempts and conflicts;
- Mine PTS issued by day, policy version, level and cohort;
- XP issued by source and policy version, daily-cap saturation and pending backlog;
- referral attribution failures, qualification outcomes, cap rejections, fraud holds and settlement delays;
- worker lag, retries, dead-letter counts, transaction failures and reconciliation mismatches;
- leaderboard generation latency, stale snapshots and excluded/review-held entries.
Alert on issuance spikes, transaction-error spikes, stuck CLAIMABLE sessions, growing pending queues, worker inactivity and reconciliation mismatches. Set thresholds after supply simulation and baseline observation, not by guesswork.
- Never log authentication tokens, OTPs, passwords, full referral codes in public logs, private messages or raw uploaded content.

### 20.6 Kill switches and degraded operation
- Provide server-side feature flags to disable new session starts, claims, XP awards, referral awards, boosters and leaderboard publication independently.
- A kill switch stops new issuance without deleting history or hiding already committed ledger entries.
- If Mine dependencies are unhealthy, return a stable retryable error and preserve committed state. Never fall back to client-side balance mutation.
- Keep read-only history/summary available when safe, even if issuance is paused. Clearly label paused state in the UI.
- Admin overrides require authorized role, reason, actor ID, timestamp and immutable audit entry. Apply least privilege; general admins must not have unrestricted ledger mutation.

### 20.7 Rollout gates
Do not enable public Mine issuance until all gates pass:
1. Product approves reward amounts, caps, thresholds, referral rules and policy ownership.
2. Repository integration and schema migration plan is reviewed; Earn, Wallet, referral, authentication and navigation regression coverage passes.
3. An isolated transaction-capable MongoDB integration environment passes rollback, unique-index, concurrent-start and concurrent-claim tests.
4. Abuse tests cover replay, multi-account referral abuse, duplicate event delivery, self-interaction, spam, moderation reversal and daily-cap overflow.
5. Load tests establish safe worker concurrency, leaderboard query performance and database index behavior.
6. Monitoring, alert routing, admin review, appeal ownership, kill switches, privacy/retention policy and support playbooks are ready.
7. Android real-device tests cover offline/reconnect, app termination, device clock changes, duplicate taps, expired sessions, accessibility and localization.
8. A controlled internal/staged cohort validates actual issuance and support burden before wider rollout.
9. A rollback plan is documented. Rollback disables new issuance and preserves audit/history; it does not erase or silently reverse valid committed rewards.

### 20.8 Support and dispute handling
- Provide user-visible transaction history with session start/end, claimed amount, policy version label, timestamp and stable reference ID. Do not reveal internal fraud signals.
- Support staff may inspect records but cannot directly edit balances. Corrections use separately authorized compensating ledger entries with reason and linked original entry.
- Referral and leaderboard holds need a documented review owner, response target, decision reason and appeal path before those programmes are enabled.
- Support responses distinguish pending, processing, credited, reversed and rejected. Never promise a pending reward is guaranteed before eligibility and issuance are finalized.

### 20.9 UI accessibility and device resilience
- Primary actions need accessible labels, logical focus order, adequate contrast and touch targets, and must not rely on color or animation alone.
- Respect Android reduced-motion/system animation preferences; avoid continuous high-cost effects that materially drain battery or cause heat.
- Provide loading, empty, offline, retryable error, conflict, active, claimable, claimed and paused states with clear text.
- Localize all user-facing strings using the app's supported language system; do not hard-code a separate Mine-only language preference.
- Debounce accidental duplicate taps in UI, but server idempotency remains the correctness guarantee.
