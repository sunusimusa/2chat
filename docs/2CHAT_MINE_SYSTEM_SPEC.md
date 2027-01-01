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

- Integrate the existing Daily Check-in experience into the Mine dashboard.
- Use the `Africa/Lagos` calendar day for Nigerian pilot accounting, matching existing Earn behavior.
- One successful check-in per account per Nigeria calendar day.
- Prevent duplicate credits with a unique server-side idempotency key.
- Streak display must derive from consecutive valid check-in records, not client-local storage.
- Any streak bonus (the reference image illustrates a +50 PTS reward at Day 7) is illustrative and must be configured/approved before activation.
- Decide whether the existing Earn daily check-in also triggers a Mine check-in event. Recommended: one verified check-in action can create separately defined Earn and Mine ledger entries only if both reward policies explicitly allow it; never duplicate the same ledger credit.

## 7. Tasks and reward qualification

The reference image shows these example task cards:

| Example task | Reference reward | Qualification / safeguard |
|---|---:|---|
| Watch a Short Video | +15 PTS | Verified eligible watch; enforce duration, visibility, and replay limits |
| Follow a Page | +10 PTS | First qualifying follow only; define whether unfollowing reverses eligibility |
| Comment on a Post | +10 PTS | Valid, non-spam comment; moderation and per-day limits |
| Share a Post | +20 PTS | Successful in-app share action; prevent repeated self-share farming |

These values are **reference-image examples, not approved production reward rates**.

Task engine requirements:
- Task definitions, reward amounts, caps, availability, and eligibility must be server-configured.
- Record each qualifying event with source object ID, user ID, task ID, timestamp, and idempotency key.
- Never trust a client-submitted “task completed” flag or timer.
- Add daily/weekly caps and abuse detection.
- Rejected/removed content must not qualify where moderation approval is required.
- Avoid rewarding raw message volume or low-quality repetitive comments; reward genuine activity with sensible caps.
- A task must state its reward and qualification criteria before the user starts it.

## 8. Mining Boosters

The reference image illustrates:
- x2 Speed — 24 hours
- x3 Speed — 3 days
- x5 Speed — 7 days

These are visual/product concepts only. Before enabling boosters, define:
- Whether they are earned, promotional, or purchasable.
- Whether duration counts in real time or only during active sessions.
- Whether boosts stack (recommended: no stacking; apply one highest eligible multiplier).
- Whether boosts affect only Mine Points or also level progress (recommended: points only; never bypass level qualification).
- Expiry, refunds, cancellation, fraud, and purchase verification rules.

**Initial release recommendation:** render the booster section in the reference design but keep unavailable boosters clearly disabled/“Coming Soon” until issuance limits, funding, purchase policy, and anti-abuse controls are approved. Do not introduce paid multipliers in the first release.

## 9. Mine Points ledger and balance

Create a dedicated Mine ledger; do not reuse or mix the existing EarnLedger or Wallet balance.

Ledger requirements:
- Append-only entries for mining claims, task rewards, check-ins, streak rewards, approved adjustments, and reversals.
- Unique idempotency keys for every reward source.
- Store user, source type, source ID, amount, policy/version, and server timestamp.
- Derive balance from ledger or maintain a transactionally consistent balance projection.
- No client-side balance writes.
- Admin adjustments require authorization, reason, audit trail, and reversal support.
- Pagination and user scoping for history endpoints.

Existing 2Chat Earn policy explicitly treats Earn points as non-cash, non-crypto promotional units and keeps conversion disabled. Mine must preserve this separation.

## 10. Leaderboard

- Provide weekly leaderboard preview and “See All”.
- Rank using a clearly defined metric (recommended: eligible Mine Points earned during the leaderboard week, not lifetime balance).
- Define week boundary in `Africa/Lagos`.
- Use stable tie-breaking rules.
- Respect account privacy, blocking, moderation, and deleted/suspended account handling.
- Do not expose email, phone number, private profile data, or internal identifiers.
- Prevent leaderboard farming through task caps, event validation, and anomaly monitoring.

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

## 16. Decisions still required before production implementation

1. Total Mine Points issuance ceiling and monitoring/adjustment policy for the proposed 2.0–6.5 PTS/hr schedule.
2. Review/approve the proposed cumulative XP thresholds and activity XP awards/caps above.
3. Whether Mine check-in is a separate reward or a shared event with Earn.
4. Final task rewards, caps, and eligibility details.
5. Streak reward schedule and reset rules.
6. Leaderboard metric and weekly reset boundary.
7. Whether boosters are earned, promotional, or paid, and their stacking/expiry rules.
8. Whether users can ever lose a level (recommended: no, absent an explicitly approved seasonal system).

Until these are approved, all unapproved sample rates and reward amounts remain configurable examples, not production promises.
