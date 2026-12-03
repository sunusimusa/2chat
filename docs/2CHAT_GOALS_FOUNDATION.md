# 2Chat Goals — Foundation

## Delivery boundary
This document describes the Goals feature and its bilingual discovery extension. The current branch changes only the Goals controller, route, page, intent matcher, tests, and documentation. It does not modify the existing Home feed, chat, Shorts, wallet, groups, user schema, Android project, or release workflows.

## Product intent
2Chat Goals helps a member turn an intention into a personal goal, break it into small milestones, and track progress. Goals are private by default. The Hausa-English intent discovery phase adds deterministic keyword/synonym matching against approved public Posts and Shorts for the signed-in goal owner. The goal and its milestones remain private; only public content is returned. Community matching, creator recommendations, AI journeys, streaks, and notifications remain out of scope.

## Files added
- `models/Goal.js`: user-owned goals.
- `models/GoalMilestone.js`: user-owned steps attached to goals.
- `controllers/goalController.js`: validation, CRUD/progress operations, and owner-scoped content discovery.
- `routes/goalRoutes.js`: authenticated API routes.
- `public/goals.html`: standalone responsive page.
- `public/css/goals.css`: isolated page styling.
- `public/js/goals.js`: isolated client behavior using the existing Bearer token in localStorage, bilingual category hints, and discovery previews.
- `utils/goalIntentMatcher.js`: Hausa/English normalization and keyword/synonym expansion (deterministic; no external AI service).
- `docs/2CHAT_GOALS_FOUNDATION.md`: scope and integration notes.
- `tests/goals-controller.test.js`: isolated controller regression tests using model mocks.
- `.github/workflows/goals-controller-tests.yml`: syntax and controller test workflow.
- `package.json`: additive `test:goals` script; existing scripts and dependencies are preserved.

## API
All endpoints require the repository's existing `middleware/auth.js` Bearer-token middleware.

- `GET /api/goals` — list the signed-in user's goals and milestones.
- `POST /api/goals` — create a goal.
- `PATCH /api/goals/:goalId` — update goal metadata/status.
- `DELETE /api/goals/:goalId` — delete a goal and its milestones.
- `POST /api/goals/:goalId/milestones` — add a step.
- `PATCH /api/goals/:goalId/milestones/:milestoneId/toggle` — toggle step completion.
- `GET /api/goals/:goalId/discover` — find approved public Posts and Shorts relevant to the authenticated owner's goal.

Initial-version constraints:
- Goals are private only; public/follower visibility is not enabled.
- Maximum 30 milestones per goal.
- There is no artificial goal-count cap in this foundation; adding a hard quota safely requires a concurrency-aware quota design.
- Goal titles: 3–80 characters; descriptions: up to 500.
- Milestone titles: 2–120 characters; descriptions: up to 300.
- Every query is scoped to the authenticated user.
- New goals default to private visibility.
- Goal ownership is enforced on every read/write query.

## Integration boundary
The existing `main` branch mounts `/api/goals` and links `/goals.html` from the Home header and side menu. This discovery extension adds one authenticated GET route to the existing `goalRoutes`; it does not change existing navigation or release workflows.

## Before integration
1. Run syntax checks on the new files.
2. Test API auth and ownership isolation with a test database.
3. Test creation, validation, milestone completion, pause/resume, completion, and deletion.
4. Add route mounting and navigation only in a separate integration PR after regression testing.
5. Never merge to `main` or generate APK/AAB as part of this foundation branch.

## Future phases (not implemented)
- Broader semantic intent understanding beyond the current bilingual keyword/synonym dictionary.
- Communities and creator suggestions relevant to a goal.
- Private learning collections.
- Progress summaries and opt-in reminders.
- AI-guided journeys only after usage evidence, safety design, and cost controls.
