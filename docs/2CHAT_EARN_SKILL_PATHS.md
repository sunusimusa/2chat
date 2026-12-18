# 2Chat Earn — Skill-to-Opportunity Product Foundation

## Purpose

Extend 2Chat with a practical path that helps members discover a suitable online-work skill, learn it, demonstrate it through practice, and later find legitimate opportunities.

The product must not promise income, jobs, clients, or guaranteed outcomes.

## Important boundary: existing Earn points

The existing `/earn.html`, `/api/earn`, `EarnLedger`, and `EarnQuizAttempt` implement a separate promotional points pilot for community participation (daily check-in, eligible posts/Shorts, profile completion and quizzes). Those points are explicitly not cash, Wallet coins, transferable value, or withdrawable funds.

Do not repurpose, rename, silently convert, or mix that ledger with real-world income, course completion, freelance payments, or marketplace balances. Preserve all current points behavior and Wallet separation.

The new skill-to-opportunity experience must be a distinct product surface and data domain. Proposed user-facing name: **2Chat Earn — Skills & Opportunities**. The existing points pilot can remain labelled **2Chat Points** to avoid misleading users.

## Product principle

**Discover → Learn → Practice → Build Proof → Find Opportunities**

A member who selects “I have no skill yet” should not be sent directly to jobs requiring experience. They should be guided to a beginner-friendly learning path, practical exercises, and a portfolio before being shown opportunities that match their demonstrated capabilities.

## Phase 1 MVP

### 1. Skill discovery
- Show a small curated catalogue of beginner-friendly skills suitable for mobile-first learning.
- Initial suggested categories: Graphic Design, Short-form Video Editing, Content Writing, Virtual Assistance, and Website Development.
- Let members filter by interest, device/access constraints, language, and available learning time where practical.
- Explain what each skill involves and show realistic example tasks; do not imply that any skill guarantees income.

### 2. Learning paths
- Each skill has a structured path with ordered modules and lessons.
- Lessons may initially link to curated free resources or 2Chat educational Posts/Shorts; do not require a paid AI API.
- Each lesson states its objective, estimated effort, learning material, and a practical task.
- Track lesson completion server-side for the authenticated member.

### 3. Practice and evidence
- Each learning path includes practical exercises.
- Members can mark an exercise complete and optionally attach a public 2Chat Post/Short or portfolio item as evidence.
- Completion is progress, not proof of professional competence. Do not award “verified expert” status automatically.
- A future portfolio review process may add stronger evidence.

### 4. Progress dashboard
- Show selected skill, current stage, completed lessons, practice tasks, and next recommended step.
- Keep progress private by default.
- Members can pause or change a learning path without losing history.

## Phase 1 non-goals

- No job marketplace or payment processing yet.
- No cash rewards for watching content, completing lessons, or passing quizzes.
- No automatic conversion to Wallet coins.
- No paid AI dependency.
- No public skill ratings or unverified badges.
- No replacing the existing Goals, Intent Network, Shorts, Chat, or current Earn points pilot.

## Integration principles

- Goals can optionally link to a skill-learning intention, but private Goals must remain private unless the member explicitly shares them.
- Intent Network may later help members find mentors or practice partners, using its existing opt-in cards and privacy controls.
- Shorts and Posts can host educational material, but content must be curated and its quality checked.
- Chat can support member-approved mentor conversations; do not create automatic DMs.
- Reuse existing authentication and localization patterns. Start with Hausa and English copy where possible, then follow the app's supported language framework.

## Proposed data model (to validate against repository conventions before implementation)

- `Skill`: stable key, title/description translations, category, beginner level, prerequisites, device suitability, active status.
- `LearningPath`: skill reference, ordered modules/lessons, learning resource references, practical tasks, estimated effort, publication status.
- `UserSkillProgress`: owner, skill/path reference, current stage, completed lesson/task IDs, optional evidence references, started/updated timestamps, paused state.

All writes must be owner-scoped and validated server-side. Public discovery must expose only published catalogue/path content and explicitly public evidence.

## Safety, trust and quality

- Curate and review learning resources before publishing.
- Clearly label external links and never imply that 2Chat guarantees their safety or outcomes.
- Do not promote pay-to-get-a-job schemes, advance-fee requests, fake investment offers, or suspicious recruitment claims.
- Collect only necessary profile information. Do not require exact location.
- Keep progress private by default and provide pause/delete controls.
- Never claim that course completion equals professional certification.

## Success metrics

Measure meaningful progress rather than page views:
- skill discovery → skill selected;
- selected → first lesson started;
- first lesson → first practice task completed;
- learning path → portfolio evidence created;
- later, portfolio → qualified opportunity application;
- later, application → verified paid outcome (only where evidence is available).

## Implementation sequence

1. Audit existing app routes, authentication, language framework, content models, and test conventions.
2. Finalize schema and privacy/security tests.
3. Implement a read-only curated skill catalogue.
4. Implement authenticated progress APIs with owner isolation and idempotent completion.
5. Build a mobile-first skill discovery and progress UI.
6. Add tests and regression-check existing Earn points, Goals, Intent Network, Shorts, Chat, and Wallet.
7. Run staging tests on Android/WebView before release.

## Acceptance criteria for Phase 1

- Members can browse published skills and learning paths without affecting existing points.
- A member can start, pause, resume, and change a learning path.
- Lesson/task progress is stored against the authenticated member only.
- One member cannot read or modify another member's private progress.
- Repeated completion requests do not duplicate progress or rewards.
- No endpoint awards cash, Wallet coins, or existing Earn points for learning activity.
- Existing `npm run test:earn`, Goals tests, Intent Network tests, and relevant regression tests remain passing.
