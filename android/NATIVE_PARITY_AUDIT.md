# 2Chat Native Android Parity Audit

**Audit date:** 2026-12-23  
**Repository:** `sunusimusa/2chat`  
**Working branch:** `feature/native-fcm-integration`  
**Audit baseline:** `5709031582bc1f19abb236213fd77b66b6dab2fc`  
**Pull request:** [#117](https://github.com/sunusimusa/2chat/pull/117)

## Purpose

Inventory the existing 2Chat Android/web product, identify the native Android gaps and technical risks, and migrate the product incrementally to Kotlin + Jetpack Compose without losing existing behavior or destabilizing the published app.

This is a parity and engineering audit, not permission to remove features or switch the production launcher.

## Current safety constraints

- Keep `com.sunusimusa.twochat.MainActivity` as the production launcher until native parity, device testing, security review, and release checks are complete.
- Keep the native shell non-exported and non-launcher during migration.
- Do not merge PR #117, publish, or create a release AAB as part of this audit.
- Do not remove, silently disable, or redesign existing product capabilities merely because the native screen has not been built yet.
- Reuse existing authenticated backend contracts. Do not weaken server authorization or duplicate business logic in the client.
- Every migration slice must include loading, empty, error, offline, permission-denied, lifecycle, and accessibility behavior where relevant.
- CI success is compile/unit/backend-test evidence only; it is not proof of runtime parity on a real phone.

## Existing native coverage observed

The native branch currently contains Compose screens and API support for:

- Login and registration, encrypted session storage, and session restoration.
- Home/dashboard entry point.
- Profile viewing, username/bio editing, avatar and cover selection/upload.
- Private chat list and one-to-one conversation: text, replies, reactions, deletion, history pagination, image and voice message flows.
- Group list and group conversation foundation.
- Shorts feed and its upload/like/comment/view/save/share/follow actions.
- Notifications list and read-state action.
- FCM token registration and Android 13+ notification permission request.
- Secure WebView-to-native bridge used by the still-active legacy shell.

These are partial native implementations, not proof that every corresponding web feature is at parity. Each action and edge case still needs endpoint and device validation.

## Product areas not yet represented by a complete native screen

The repository's current web product includes the following areas, for which the native tree has no complete corresponding screen/flow identified in this audit:

1. **Main social feed and posts:** feed loading, create/edit/delete post, media carousel, reactions, comments, sharing, saved posts, feed pagination and refresh.
2. **Stories/status:** create/upload, audience/privacy controls, status viewer, seen state, expiry, replies and status navigation.
3. **Friends and people discovery:** friend requests, accept/reject, following/followers, people search, blocked users and connection management.
4. **Search and discovery:** global search, users/posts/pages, trending content, saved content and recommendations.
5. **Pages:** discover, create/manage, page profile, follow/unfollow, page posts/comments, insights, verification and page notifications.
6. **Goals and Intent Network:** goals, milestones/resources, intent cards, discovery/matching and related professional connections.
7. **Wallet and earnings:** wallet/balance/history, earn tasks/skills, referrals, welcome bonus, coin packages/purchases, gifts, withdrawals and payment status.
8. **Creator and professional services:** creator gifts, expert profiles, expert verification/booking, paid connections and monetization settings.
9. **Calls:** call history, incoming/outgoing call UX, audio routing, microphone/speaker/earpiece controls, call lifecycle and WebRTC runtime behavior.
10. **Account and safety settings:** privacy, notification preferences, language selection, account security, reports, account deletion and child-safety flows.
11. **Verification:** personal/creator/page verification application, payment state and badge status.

Admin dashboards and moderation consoles are separate operator tools. They should remain on their existing secure web/admin surface unless a distinct native-admin requirement is approved; they are not silently included in end-user app migration.

## Engineering findings and risks

### P0 — Release safety / correctness

- The WebView `MainActivity` remains the actual launcher; the native shell must not replace it until deep links, push routing, calls and all core journeys are covered.
- FCM notification tap intents currently route to `MainActivity`. This is intentional until native navigation and authenticated destination handling are ready.
- Full-screen incoming-call notifications, Android 13+ notification permission and Android 14+ full-screen-intent policy need physical-device validation. Do not assume the manifest permission alone guarantees full-screen presentation.
- FCM token refresh can arrive while a previous registration request is in progress. Review the current in-progress guard so a newer token cannot be dropped; implement latest-token coalescing and retry only with bounded, safe semantics.

- FCM registration currently only adds tokens to `User.fcmTokens`; there is no matching authenticated token-removal endpoint, and native sign-out clears local state without removing the device token from the signed-in account. The existing web FCM client also registers but does not unregister. This can leave a signed-out account associated with a device token and must be addressed before native release with an authenticated per-token unregister flow and account-switch tests.
- `android:usesCleartextTraffic="true"` is enabled app-wide for legacy compatibility. Audit every remaining HTTP/media/socket dependency before removing it; native API requests already enforce HTTPS.
- User-selected profile media is read into memory with a 5 MiB cap. Keep strict size/type checks and review memory behavior on low-RAM Android devices.

### P1 — Architecture / maintainability

- `NativeShellActivity.kt` is approximately 90 KB / 1,650 lines and owns authentication, navigation flags, screen state, API orchestration, media pickers, permission handling and callbacks. This is too much responsibility for one Activity and makes lifecycle bugs likely.
- `NativeAuthApi.kt` is approximately 53 KB / 1,100 lines and combines transport, JSON parsing, multipart encoding and feature-specific endpoints.
- Navigation is implemented with multiple mutable Boolean flags rather than Navigation Compose. Back-stack, deep-link, process-restoration and repeated-tap behavior need a single explicit navigation model.
- State and requests are Activity-owned rather than lifecycle-aware ViewModels/repositories. Rotation, process recreation, account switching, stale responses and cancellation need systematic coverage.
- Networking uses raw `HttpURLConnection`. Consolidate typed request/response handling, authentication, error mapping, cancellation, timeouts and bounded retry rules. Do not automatically retry non-idempotent sends/uploads without an idempotency contract.
- A second `MainActivity` class exists under package `com.twochat.app` in addition to the manifest's `com.sunusimusa.twochat.MainActivity`. Establish whether it is obsolete or referenced before deleting or changing it.
- The current test tree is primarily JVM unit tests. Add Android instrumentation/UI tests and backend contract tests for migrated journeys.

### P2 — UX, accessibility and resilience

- Establish one native design system for typography, spacing, colors, surfaces, icons, navigation and responsive layouts.
- Audit loading, empty, error, offline, retry and permission-denied states on every screen.
- Verify TalkBack labels, focus order, touch targets, font scaling, contrast and keyboard behavior.
- Verify image/video loading, playback lifecycle, upload progress, cancellation, low-memory handling and poor-network behavior.
- Add localization parity for English, Hausa, French, Spanish and Arabic, including RTL layout for Arabic. The web product already ships language dictionaries; native strings should not be scattered as hard-coded literals.
- Verify notification routing, deep links, sign-out, process death, rotation and app background/foreground transitions.

## Recommended migration sequence

### Phase 0 — Baseline and safety (current)
- Preserve launcher and production behavior.
- Record feature parity, API contracts, test evidence and known risks.
- Confirm the exact CI result for every changed commit.

### Phase 1 — Native foundation
- Introduce Navigation Compose and a typed route/back-stack model.
- Extract session/authentication, API transport and feature repositories.
- Move Activity-owned screen state into lifecycle-aware ViewModels, one feature at a time.
- Add request cancellation, stale-response protection and account-switch cleanup.
- Resolve FCM token coalescing/retry and notification/deep-link routing without changing the legacy launcher.

### Phase 2 — Core social experience
- Build native feed/posts, status/stories, people/friends, search/discovery and saved content.
- Preserve existing post, media, reaction, comment, share and privacy behavior.

### Phase 3 — Community and creator experience
- Complete Pages and Groups parity.
- Complete Shorts, creator gifts, profiles, creator/professional discovery and expert booking.

### Phase 4 — Money and account
- Wallet, earnings, referrals, bonuses, coin purchases, gifts, withdrawals and payment states.
- Account/security/privacy settings, notification settings, language, reports, blocking and account deletion.
- Calls/WebRTC and call history after routing/audio lifecycle parity is proven.

### Phase 5 — Release readiness
- Full automated regression, backend authorization/security review, accessibility audit and dependency review.
- Emulator/device matrix including API 21/22, API 23+, and current Android; low-RAM and poor-network tests.
- Validate Play policy, target SDK behavior, signing, internal/closed testing and staged rollout.
- Only after all gates pass: review launcher switch separately, then prepare a release artifact.

## Current CI evidence

- Commit `5709031582bc1f19abb236213fd77b66b6dab2fc` passed GitHub Actions run `51284164710` (run #296): Android debug compile and configured backend privacy/authorization/group tests both succeeded.
- Commit `ad88354e5d2a88098db388742b81c872f6f75c97` passed run `51283583309` (run #294): Android debug compile and configured backend tests both succeeded.
- These runs do not validate the later notification PendingIntent changes unless the exact commit is included in the run. Confirm CI for the current head before treating those changes as validated.

## Definition of native parity

A feature is not considered migrated merely because a screen exists. It must preserve the existing user-visible capabilities and backend rules, and pass:
- API contract and authorization tests.
- UI/state tests for success, empty, loading, error and offline states.
- Lifecycle tests (rotation, background/foreground, process recreation, account switch, sign-out during requests).
- Permission and media tests on supported Android versions.
- Accessibility and localization checks.
- Emulator and physical-device end-to-end validation.

**No feature is marked complete by appearance alone.**

## Phase 1 work started — FCM token refresh coalescing

- The native FCM refresh receiver now forwards the refreshed token from the broadcast instead of discarding it and always starting another Firebase token lookup.
- Native token synchronization now queues the latest token while a lookup/registration is in flight, avoids overwriting a newer refresh with an older lookup result, and processes the queued latest token after the current request completes.
- The pending token is cleared on native sign-out and Activity teardown.
- Implementation commit: `21395a5bbf447137c6664fca6cc57526ec0f497f`.
- CI run `51284947706` (run #298) was queued for this exact head at audit update time. Do not treat this implementation as validated until both jobs complete successfully.

### Phase 1 validation update

- Extracted the latest-value behavior into `NativeFcmTokenQueue` and added JVM tests for newest-token-wins, protection against an older asynchronous lookup overwriting a refresh, blank-token rejection, take/clear behavior.
- Added account-change handling so an in-flight token lookup/registration resumes synchronization for a newly signed-in account instead of leaving the new session unsynchronized.
- GitHub Actions run `51285140830` (run #300) passed Android debug compilation and unit tests plus the configured backend tests for the queue-helper/test commit `f105ce5c8b7c51f547d52d29f5e66672f527258f`.
- The subsequent account-change guard is commit `569d4c35004a16f944d1a64bddd1c7f903490cc9`; run `51285192756` (run #301) is the required validation for that follow-up. Check its final conclusion before calling the account-switch fix validated.

### FCM sign-out cleanup remediation

- Added authenticated `DELETE /api/auth/fcm-token`, which removes only the submitted token from the authenticated user's `fcmTokens` array.
- Added native API support for the DELETE endpoint.
- The native shell tracks tokens it attempted to register for each authenticated session and queues token removal on sign-out and account switch. The single-thread request executor preserves register-before-unregister ordering for an in-flight registration.
- Added backend controller tests for exact per-user removal, malformed token rejection, missing users and generic error responses. CI workflow now runs these tests and syntax-checks the auth route/controller.
- GitHub Actions run `51285865382` (run #309) completed successfully: Android debug compilation/unit tests and backend token-removal/privacy/authorization tests all passed for the FCM unregister implementation.
- Cleanup is best-effort while the app is online. Durable retry after process death/offline sign-out remains a follow-up; the existing web FCM client also needs equivalent logout cleanup before the WebView shell is retired.

### Native system Back navigation fix

- Added Compose `BackHandler` for the native shell's existing destinations.
- Android system Back now returns from a private conversation to the chat list, returns from a group conversation to the group list, and closes profile/notifications/Shorts/chat list/group list instead of immediately finishing the native Activity.
- Leaving a conversation also invalidates its in-flight request IDs and cancels active voice recording/timers so stale responses and recordings do not leak into the next screen.
- Implementation commit: `738ba6b237b15203dd96de464399d1d4e1f49a28`.
- GitHub Actions run `51288593819` (run #312) passed for this implementation: Android debug compilation and the configured backend syntax/privacy/authorization/group tests both completed successfully.
- This is a targeted back-navigation safety fix, not a replacement for the planned Navigation Compose back stack. The native shell still uses Boolean destination state and needs a typed navigation architecture before it can replace the production WebView launcher.


### Native destination-state refactor — in progress

- Replaced the five independent top-level destination booleans in `NativeShellActivity` with one mutually exclusive `NativeTopLevelDestination` state (`Home`, `ChatList`, `GroupList`, `Shorts`, `Notifications`, `Profile`).
- Updated screen selection, entry callbacks, Back handling, request guards and sign-out reset to use the typed destination state.
- This prevents contradictory top-level flags (for example, Profile and Shorts both being true) and provides a stable seam for the upcoming Navigation Compose back stack.
- The selected private-chat and selected-group conversation models remain separate for now; they carry screen data and cleanup behavior that must be migrated deliberately rather than discarded.
- Implementation commits: `969d7a50abf9893f5f9d6f34735ba6de93998151`, `02353d9504e09645cbbfb44f33ac85010b943a17`, `ae9f819b598fadba51c3559dfb794980946267b0`.
- **Validation pending:** run the Android compile/unit-test workflow for these latest Kotlin changes before treating this refactor as verified.
- This is a preparatory state refactor, not yet Navigation Compose integration or ViewModel extraction.


### Navigation Compose and first ViewModel extraction — in progress

- Added Navigation Compose `2.9.5` and a `NativeNavigationHost` with routes for Home, ChatList, GroupList, Shorts, Notifications and Profile.
- `NavController` now owns the top-level back stack. Back from a top-level screen returns to the prior destination; returning/signing out to Home clears the accumulated top-level stack.
- Kept private-chat and group-conversation Back handling ahead of the top-level navigation handler so an open conversation is closed before leaving its list.
- Extracted top-level destination state from `NativeShellActivity` into `NativeShellViewModel`, which survives Activity recreation through the Android ViewModel lifecycle.
- Added JVM tests for the ViewModel's initial destination, destination changes and route round-trips.
- The existing screen rendering and most feature state/network orchestration still reside in `NativeShellActivity`. This is intentional staged migration: next extract one feature slice (profile or notifications) into a repository + ViewModel with loading/error state and request cancellation, then apply the pattern to chat/groups/Shorts.
- Validation for the latest navigation/ViewModel commits is pending. Earlier intermediate CI failures occurred before the Navigation Compose dependency and host file were both present in the branch; do not treat those intermediate runs as final validation.
- The production launcher remains the legacy WebView Activity. No merge, release AAB or Play Store publishing.


### Notifications feature extraction — implementation added, CI validation pending

- Added `NativeNotificationsRepository` as the feature data boundary for notification API access.
- Added `NativeNotificationsViewModel` with lifecycle-aware coroutine execution, immutable `StateFlow` UI state, loading/error/empty handling, request-generation protection against stale responses, and cancellation invalidation when the user signs out.
- Moved notification list loading and mark-as-read state updates out of `NativeShellActivity` into the ViewModel.
- The Activity now observes notification state with Compose `collectAsState`; the screen continues using the same notification UI and API contracts.
- Added unit tests for initial state and missing-credentials behavior. CI is running; these tests and Android compile must pass before this slice is considered validated.


### Shorts feed action extraction and CI validation — 2026-12-23

- Moved Shorts upload, view, like, comment, save and follow network work behind `NativeShortsViewModel` and `NativeShortsRepository`; the Activity retains Android-specific URI handling and system-share intents.
- Upload streams are closed within repository execution. Coroutine cancellation is rethrown rather than converted into an ordinary network failure, and session-generation checks prevent stale callbacks from mutating state after sign-out/reset.
- Added a pure `NativeShortsFeedPolicy` for rejecting blank and duplicate video IDs before prepending a newly uploaded Short.
- The initial JVM tests that directly constructed Android `JSONObject` values failed because local Android JSON stubs are not functional in ordinary JVM unit tests. Those tests were replaced with focused tests of the pure insertion policy.
- Final head `cbad58859089bde5a810443c687838951c6d6f0c` passed GitHub Actions run `51314279520` (run #366): Android debug compilation and the configured backend security/authorization checks both succeeded.
- The pure policy tests validate blank/duplicate/new-ID decisions; they do not constitute an Android runtime test of JSON feed insertion or prove Shorts parity on a device.

### Current validation boundary

- PR #117 remains open, Draft and unmerged. The production launcher remains the legacy WebView Activity.
- No release APK/AAB was built and no Play Store release was prepared.
- The successful CI run is limited to the workflow's configured Android debug compile/unit tests and backend checks. Emulator, physical-device, accessibility, localization, lifecycle/process-death and complete native feature-parity validation remain outstanding.


### Phase 2 started — Native Feed foundation (2026-12-23)

- Added a native Feed top-level destination and a dashboard entry point.
- Added `NativeAuthApi.getPosts`, `likePost` and `commentPost`, reusing the existing `/api/posts/`, `/api/posts/like` and `/api/posts/comment` contracts. No backend authorization or business rules were changed.
- Added `NativeFeedRepository` and `NativeFeedViewModel` with loading/error state, request-generation protection, cancellation propagation, session invalidation on clear, and per-post action guards.
- Added a Compose Feed list that displays post text, available image media, like/comment counts, the latest three comments, and allows like/comment actions.
- Current scope is deliberately partial: native post creation/media upload, edit/delete, replies, sharing, saved posts, pagination, video playback, feed ranking/privacy behavior and complete moderation filtering are not yet implemented or validated. The current GET endpoint returns the existing backend feed response; this migration slice does not silently alter its visibility rules.
- Android CI for the new Feed files and shell integration is pending. Do not treat the feature as validated until the latest-head workflow succeeds.


### Native Feed follow-up — text post composer (2026-12-23)

- Added a native text-only post composer and wired it to the existing protected `POST /api/posts/create` route. The backend's existing `upload.array("file", 5)` middleware and post creation validation remain unchanged.
- Added `NativeAuthApi.createTextPost`, ViewModel publishing state, duplicate-submit protection, and a success confirmation that remains visible after the feed refresh.
- The composer intentionally supports text-only posts at this stage. Photo/video selection and multipart upload are not implemented yet; the Feed is not complete.
- The prior Android CI run `51316656940` failed on the comment-preview loop because `JSONArray` is not a Kotlin collection. That loop was corrected to use explicit integer bounds. No passing CI run for the corrected/newest head has been confirmed yet.
- Next Feed work: implement safe photo/video upload against the existing multipart contract, then owner-only edit/delete, comment replies, and validated share/saved behavior. Preserve the current backend authorization rules and do not invent endpoints.


### Native Feed follow-up — media composer and multipart upload (2026-12-24)

- Added photo selection (up to five) and a separate single-video selection flow to the native Feed composer.
- Added native multipart upload to the existing protected `POST /api/posts/create` route using the existing repeated `file` form field and `text` field. No backend route, middleware, media signature validation, or authorization behavior was changed.
- Client-side selection accepts JPEG, PNG, WebP, GIF, MP4 and WebM MIME types, checks non-empty content and caps the combined in-memory payload at 50 MB. The backend continues to perform file-signature validation; MIME declarations alone are not trusted.
- Upload preparation runs off the UI thread, closes each content stream, and only clears the selected media after a successful publish so the user can retry a failed upload.
- The backend multer limit is 100 MB per file; this native client intentionally imposes a lower 50 MB combined limit to bound memory use while using byte-array multipart transfer. A streaming upload refactor and low-memory device testing remain open.
- The multipart transport and picker integration are newly added and not yet CI/device validated. Feed is still incomplete: owner-only edit/delete, replies, share/saved behavior, video playback, accessibility, and full moderation/privacy parity remain outstanding.

- Extracted pure `NativePostUploadPolicy` validation from the HTTP client and added JVM tests for five-image acceptance, six-file rejection, video/photo mixing, unsupported media and empty files. These tests await the latest CI result.

## Execution queue reset — 2026-12-24

This section supersedes any earlier broad list that mixed already-started native work with untouched work. "Already started" does not mean feature parity is complete; it means the module has an existing native implementation and must not be repeatedly restarted or have working behavior rewritten without a demonstrated defect.

### Existing native work — preserve and do not restart

- **Feed/Posts:** native destination, feed loading, like/comment, text composer, photo/video picker and multipart upload are implemented as a partial foundation. Remaining parity items stay within the Feed completion pass; do not repeat the already implemented composer/upload work.
- **Shorts:** native feed and upload/like/comment/view/save/share/follow foundations exist, with ViewModel/repository extraction.
- **Chat/Groups and sharing:** private chat, group list/conversation, text/reply/reaction/delete, image and voice message foundations exist. Validate missing capabilities as targeted gaps; do not rebuild these flows.
- **Profile:** native profile view/edit and avatar/cover upload foundations exist.
- **Notifications/security foundation:** native notifications/read-state, FCM registration/token cleanup foundation and WebView bridge security work exist. This is not full account/privacy/security parity.
- **Authentication/Home:** native login/registration, encrypted session restoration and dashboard foundations exist.

These modules are removed from the untouched-work queue. Their partial parity gaps remain recorded in their respective sections and are addressed only as targeted completion or regression fixes.

### Untouched native feature work — next queue

1. **Stories/Status — implementation and validation in progress.** Native list, text/photo/video publish, viewer and authenticated view tracking now exist. Complete API/security, lifecycle, accessibility/localization, WebView regression and Android device validation before moving to Friends/Follow.
2. **Friends/Follow.** Native people/friend requests/followers/following management is not implemented.
3. **Search/Explore.** Native global search and discovery flows are not implemented.
4. **Pages.** Native Pages discovery, creation/management, follow and insights flows are not implemented.
5. **Calls — voice/video.** Native call UI, WebRTC lifecycle and audio routing are not implemented.
6. **Wallet/Earn Points.** Native wallet, ledger, earn tasks and payment-state flows are not implemented.
7. **Gifts/Monetization.** Native gifts, creator monetization and related purchase flows are not implemented.
8. **Goals/Intent Network.** Native goals, milestones, intent cards and matching flows are not implemented.
9. **Verification/Privacy/Settings.** Native verification applications, privacy controls, account settings, blocking/reporting and deletion flows are not implemented as a complete native area.

### Stories/Status first-pass security finding

The existing `routes/statusRoutes.js` currently declares create, list, get-by-ID and view routes without attaching the existing `middleware/auth.js` `protect` middleware. The existing `statusController.js` accepts `username` from request bodies for create/view operations. Therefore the native migration must not simply wire these endpoints and trust client-supplied identity. Before enabling native create/view actions, establish authenticated identity from `req.user`, confirm compatibility with the existing web client, and add authorization/privacy tests. Do not silently change the public web experience or status audience rules.

### Work discipline

- One module at a time, in the queue above.
- Do not reopen a module already implemented merely to repeat refactoring.
- Every module gets a scoped gap list; close only evidenced gaps.
- Preserve existing backend contracts and user-visible behavior unless a security defect requires a carefully tested correction.
- Mark a module as parity-complete only after API, UI, lifecycle, accessibility/localization and device validation; CI alone is insufficient.
- Keep PR #117 Draft/unmerged and the legacy launcher active. No release APK/AAB or publication without explicit approval.

## Stories/Status implementation slice — 2026-12-24

Implemented in the native migration branch:

- Added a native Stories/Status destination and dashboard entry.
- Added native status listing grouped by username, text-status publishing, image/video picker upload, status viewer for text/image/video, and authenticated view tracking.
- Native status media upload currently accepts JPEG, PNG, WebP, GIF, MP4 and WebM, capped client-side at 10 MiB per item. It uses the existing JSON/data-URI status contract; this duplicates media in memory and is not yet optimized for low-memory devices.
- Status text is limited to 500 characters in the native composer.
- Existing web status publishing and view tracking now send the bearer token; client-supplied username/avatar are no longer trusted for create/view operations.
- `POST /api/status/create` and `PUT /api/status/view/:id` now use the existing `protect` middleware. Controller identity is derived from `req.user`.
- Backend status creation validates mediaType, text length and media payload length. Status list and single-status retrieval omit expired records.

Security/compatibility notes:

- Status list and single-status retrieval remain public, matching the current web behavior. The current Status model does not implement audience/privacy controls; do not claim friend-only or custom-audience support.
- View tracking is authenticated but remains a username-based view list in the existing schema. A later hardening pass should consider user-ID references and concurrency-safe atomic updates.
- Existing status media is stored as a data URI in the current backend contract. The native implementation preserves that contract rather than changing storage providers.
- Server-side data-URI validation now checks allowed MIME types, base64 structure, decoded size (10 MiB) and file signatures for JPEG, PNG, GIF, WebP, MP4 and WebM. Dedicated streaming upload/storage is still absent; the existing JSON/data-URI contract duplicates media in memory.
- Native viewer is a first pass. Validate video lifecycle, playback interruption, process recreation, screen reader behavior, localization, and actual Android device performance.
- The legacy web client remains active. Its text/photo/video publishing and view tracking were updated to authenticate requests; regression-test these flows against the deployed backend before release.

Status: **in progress — not parity-complete**. Android compile and backend tests passed at commit `2a24f40fef1e81962db0730219a99eb3f2674057`. Server-side media signature validation and its tests were added afterward; their latest-head CI result is pending. Device/lifecycle and legacy WebView regression validation remain outstanding. Do not merge PR #117 or switch the launcher.


### Stories/Status follow-up — sequential viewing and avatar URL handling (2026-12-24)

- Updated the native story viewer to retain the selected user's active status sequence and provide Previous/Next navigation. The feed is sorted newest-first by the existing API, so opening a group starts with its newest status.
- Each navigation step invokes the existing authenticated view-tracking callback for that status. This preserves the current backend contract; the schema still records viewers by username and is not concurrency-safe.
- Normalized relative avatar paths against the configured native API base URL while preserving absolute HTTP(S) avatar URLs.
- Added no new backend endpoint and did not change the legacy web status response shape.
- The preceding CI run #424 succeeded for commit `524d68e49ade2d351e6409a49ba7a2bd8c34fd32`; it does **not** validate this subsequent UI commit. A fresh latest-head Android compile and backend run is required.
- Native story viewing remains in progress. Video lifecycle, playback interruption, exact legacy background rendering, accessibility/localization, web regression, process recreation and physical-device validation remain open.


### Stories/Status hardening — atomic view tracking (2026-12-24)

- Replaced read-then-save view insertion with a conditional MongoDB update that only pushes the authenticated viewer when that username is not already present. This closes the duplicate-view race between concurrent requests for the same status/viewer.
- The controller then reads the current view list to return the updated count. This adds a second database read; the existing schema remains username-based and is not migrated to user-ID references in this slice.
- Added a security test asserting the authenticated username is used in the atomic filter and pushed view record, rather than any client-supplied username.
- The first test attempt failed because its mocked findOne was declared async, returning a Promise instead of the Mongoose-style chainable query object required by select/lean. The mock was corrected; no production security check was weakened.
- CI run #427 failed one backend test (43 passed, 1 failed); Android debug compilation succeeded. The corrected latest-head run #428 passed backend checks. Android compilation was still running at the last recorded poll and must be confirmed before this commit is considered fully CI-green.


## 2026-12-24 implementation update — Stories hardening and Friends slice

### Stories / Status

- Added native Stories destination, Compose list grouped by account, text publishing, image/video picker and viewer with sequential navigation.
- Added authenticated status creation and view tracking; server derives author/viewer identity from `req.user`.
- Added strict server-side data-URI MIME/signature/size validation and tests for supported image/video formats, malformed payloads, mismatched signatures and oversize media.
- Expired statuses are excluded from list and single-status lookup. View tracking uses a conditional atomic update to prevent concurrent duplicate view records for the same username/status.
- Remaining: current schema still stores viewer usernames rather than stable user IDs; list and single-status reads remain public for web compatibility; no audience/privacy controls; native video data-URI playback and lifecycle require device validation; selected legacy background values are not faithfully rendered; upload still uses Base64 JSON and duplicates media in memory. No physical-device test has been completed.

### Friends / Follow

- Hardened all `/api/friends` routes with authentication.
- Friend request sender identity now comes from `req.user`; client-supplied sender identity is ignored.
- Accept/reject operations are scoped to a pending request addressed to the authenticated recipient; request inbox reads are scoped to the authenticated account.
- Added regression tests for route authentication, spoofed sender identity, cross-account inbox access and unauthorized accept/reject.
- Added native Friends & Follow destination, dashboard entry, Compose list for friends and pending requests, send/accept/reject actions, and lifecycle ViewModel/API calls.
- This is an initial friend-request/friends-list slice only. Native follower/following management, follow/unfollow, people search/discovery, blocked-user management, notifications, and full privacy parity remain incomplete. Backend friend request flow still needs broader concurrency, duplicate/reverse-request, block-policy and notification review.

### CI evidence

- Runs `51550508550` and `51550601188` completed successfully for Stories backend checks and Android debug compilation.
- Runs `51570480298` and `51570547115` completed successfully after friend API authorization changes and security tests.
- Run `51571224107` completed successfully for the new Friends destination/navigation enum.
- Run `51571303608` backend job passed; Android compile was still running at last poll.
- Run `51571375491` backend job passed; Android compile was still running at last poll.
- CI success is not a substitute for emulator/physical-device, accessibility, lifecycle, privacy and full web regression testing.
- PR #117 remains Draft and unmerged. Production launcher remains the legacy WebView. No release APK/AAB has been built.


### Friends / Follow — follow action slice

- Confirmed the existing backend toggle contract is `PUT /api/users/follow` with `targetUsername`; the controller already prevents self-follow and enforces bilateral block protection.
- Added native API and ViewModel wiring for the existing follow/unfollow toggle, and exposed it in the Friends screen alongside friend requests.
- Hardened friend-request creation against a reverse pending request: if the target has already sent the current user a request, the API returns `409 INCOMING_REQUEST_EXISTS` rather than creating a duplicate opposite-direction request.
- Added a regression test proving the reverse pending request is not duplicated.
- Remaining Friends parity: native people search/discovery, followers/following lists, blocked-user list/unblock controls, and clear current follow-state labels. The current follow button invokes the existing toggle, so the UI does not yet label its next action as Follow versus Unfollow.


### Friends / Follow — People Search and Blocked Users slice

- Added native authenticated People Search API integration using the existing `GET /api/users/search/:keyword` endpoint.
- Added native blocked-user list and unblock API integration using existing `GET /api/users/blocked` and `DELETE /api/users/block/:userId` endpoints.
- Added People Search results and blocked-user list/unblock controls to the native Friends screen; no new backend endpoints were introduced.
- Fixed the search controller's internal user projection to include `phoneNumberVerified`, which is required for its existing contact-based `canMessage` decision. The response continues to return only the intentionally mapped public fields and does not expose phone numbers.
- These are initial UI/API slices. Native followers/following lists, explicit follow-state labels, rate limiting for search, device lifecycle/accessibility/localization testing and broader privacy review remain outstanding.
- CI is running for the newest native Friends screen and API changes; do not treat them as passed until the run for the latest branch commit completes successfully.


### 2026-12-24 — Friends / Follow relationship visibility

- Verified the native shell Kotlin syntax repair at commit `7a68919a77ae522337ffe8329f1ec140fde476c4`: Android debug compile and backend checks both passed in run `51641045707`.
- Native Friends ViewModel now loads the authenticated user's profile using the existing protected profile endpoint and extracts the existing `followers` and `following` username arrays.
- Added Followers and Following lists to the Friends screen; no new backend endpoint or database schema change was needed.
- Follow controls now label the action as Follow or Unfollow based on the latest loaded following list; a successful toggle refreshes the lists through the existing ViewModel action flow.
- People Search results are now displayed inside the bounded scroll area, capped to ten visible results to avoid unbounded vertical growth.
- Latest CI runs for commits `4cde3220fdbe804fa0058d741b87de83ffab7cfd`, `97b6fd6d5388dafaecaa2eb93b1fd30976525ca9`, `a6b8730f9ed27a05bf788407a0a680dbc670b043`, and `be184132f6697c5960cac468a2588b660129f704` were queued or in progress at the time of this audit update. Verify the run for the latest branch head before calling the slice build-verified.
- Outstanding: robust debounce/cancellation for search, paging for large result sets, follower/following privacy policy confirmation, block/follow race handling, accessibility/localization, web regression, and real-device lifecycle testing.


## 2026-12-24 — Welcome Bonus changed from 500MB to 1,000 Wallet Coins

- Replaced the old first-50-users 500MB launch-promotion controller with a one-time 1,000 Wallet Coin welcome bonus.
- New registrations are explicitly marked `welcomeBonusEligible: true`; existing accounts default to false and cannot claim the new-user promotion.
- Added a dedicated `WelcomeCoinBonusClaim` record with a unique user ID and a MongoDB transaction that atomically creates the claim, increments only `Wallet.coins` by 1,000, and clears the user's eligibility marker.
- The credit does not increment `Wallet.totalPurchased`, `Wallet.totalEarned`, creator cash balance, or withdrawal balances.
- Registration attempts automatic credit after wallet creation. If the transaction is temporarily unavailable, the eligibility marker remains true so the authenticated welcome-bonus claim endpoint can safely retry; the unique claim and transaction prevent double credit.
- Removed network selection, reseller/data-delivery wording, and first-50 capacity UI from `public/welcome-bonus.html`. It now shows 1,000 coins and offers retry only when the signed-in account is eligible.
- Legacy 500MB campaign/claim model files and historical database records are intentionally retained but no longer used by the active welcome-bonus controller. Do not delete historical records without a separate migration/retention decision.
- Added tests for first credit, duplicate idempotency, ineligible existing accounts, and separation from purchased coins/creator earnings.
- CI has been updated to run the new welcome-bonus test file and syntax checks. Verify the latest workflow run before considering this change validated.


## 2026-12-24 — Native Search / Explore implementation slice

- Added `Explore` as a native top-level destination and a dashboard entry without changing the production WebView launcher.
- Added native People search using the existing authenticated `GET /api/users/search/:keyword` endpoint. Existing backend search excludes the signed-in user, accounts that either side has blocked, and exposes only its existing safe search response fields.
- Added active Page discovery using existing `GET /api/pages/discover?page=1&limit=20&q=...`; the endpoint filters to active Pages, ranks by follower count and creation date, and uses optional authentication to return the signed-in user's follow state.
- Added follow/unfollow Page actions using the existing protected `POST/DELETE /api/pages/:pageId/follow` endpoints. People follow actions reuse the existing protected follow endpoint.
- Search input is capped at 80 characters and debounced by 350ms. New searches cancel the previous coroutine and use a generation guard so stale results cannot overwrite the current query. Empty People search does not call the backend; empty Page search loads discovery recommendations.
- Current native Explore UI intentionally supports People and Pages only. Shorts/hashtag search remains in the existing Web Search experience and has not been ported into this native slice.
- Native result rows currently support follow actions but do not yet open dedicated user/Page detail screens. Do not route another user's profile into the account-owner profile editor; dedicated public profile and Page detail destinations remain separate work.
- CI path filters include the new Explore files. Latest compile and backend checks are being verified against the latest branch head; no physical-device testing has been performed.
- Remaining work: add pagination/infinite scroll for Page discovery (current request is first 20), refine People follow/unfollow presentation and state refresh, add safe public profile/Page detail navigation, test Page follow authorization and block filtering, add accessibility/localization/RTL coverage, and run device + web regression tests.


## 2026-12-24 — Search / Explore hardening

- Native Explore is wired as a dedicated top-level destination and supports People and public Pages discovery, debounced search, refresh, follow/unfollow, and opening a person profile through the existing profile screen.
- Fixed the empty-query People Explore path: it now loads the existing protected, paginated `/api/users/all?page=1&limit=20` endpoint instead of sending an invalid empty keyword to `/api/users/search`.
- People search remains authenticated, escapes regular-expression metacharacters, caps results at 30, excludes the signed-in user and accounts blocked in either direction, and returns only the limited public fields needed by Explore plus message eligibility.
- Added authoritative `isFollowing` to people search results so Follow/Following labels can be refreshed from the server after an action.
- Added a per-process authenticated people-search rate limit of 30 requests per minute.
- Page discovery continues to return active public Pages only, safely escapes query/category matching, bounds page size to 30, and reports the current user's follow state.
- Added `tests/user-search.security.test.js` for block filtering, follow-state output, data minimization, and invalid keyword rejection. CI backend job passed for commit `23a722180cea9fbf85d21e3ca0a83b87accd64a0`; Android debug compile was still in progress when this note was written.
- Remaining gaps: native Page detail navigation is not implemented; native Explore currently covers People and Pages, while Shorts hashtag/caption search remains available on the existing web Search screen and is not yet a native Explore tab. Search pagination/infinite scroll and multi-device search UX tests remain outstanding.

## 2026-12-24 — Search / Explore follow-up

- Added native Shorts search using the existing public `GET /api/shorts/search/:keyword` endpoint. It searches approved Shorts by caption, hashtag, or username; the native Explore UI now has People, Pages, and Shorts tabs.
- Added a Page-detail API wrapper and ViewModel loading entry point. The Page detail screen still needs to be connected to the Explore result-row click and verified in Android compile; do not count Page detail as complete yet.
- The latest Android debug compile and backend checks for the follow-up commits are running; no result is claimed until GitHub reports completion.
- Search / Explore is therefore not yet signed off: Page detail navigation, pagination/infinite scroll, visual/accessibility review, and physical-device testing remain.

## 2026-12-24 — Explore verification update

- GitHub Actions run for commit `0730ec9c248a9a75d99af225f8d4fcff70f52fc6` completed successfully: Android debug compile, backend/API checks, page tests and language tests all passed.
- Follow-up fix in commit `6190839c9b4b49d3a655242338d51b1a5e396aa1` keeps suggested People results available when the user clears the search field, by allowing the blank-query discovery request to run. CI for this commit is pending at the time of this note.
- Native Page detail API and ViewModel loading function exist, but the Explore screen click-through is not yet wired. Shorts search results currently display metadata only and do not yet open the Shorts viewer. These are known incomplete interactions, not completed features.
- Remaining Search / Explore work: wire Page detail screen and Shorts viewer navigation, add pagination/infinite scroll, verify empty/error/loading states and accessibility, then run web regression and physical-device tests. Do not sign off until all are complete.


## 2026-12-24 — Search / Explore navigation completion slice

- Verified the earlier Explore navigation callback wiring: selecting a Page result now opens the native Page detail state loaded through the existing public username endpoint. The detail view includes the Page's public identity, category, verification indicator, description, follower count and available public contact/location fields.
- Made the Page detail content vertically scrollable to avoid clipping on smaller Android screens.
- Shorts result rows now have an explicit Watch action and open the existing native Shorts destination. The selected search result is prepended to the in-memory Shorts feed before navigation so it is available at the top of the viewer.
- Existing native Shorts playback remains subject to the same trusted HTTPS media-host allowlist and Android VideoView lifecycle behavior; actual device playback still needs testing.
- CI for the current follow-up commits is running. Do not mark these changes compile-verified until the workflow for the latest branch SHA completes successfully.
- Remaining Search / Explore gaps: pagination for People search and Shorts search (existing search endpoints are bounded); a true paginated load-more interaction; preserve selected Short if the Shorts feed reload races with navigation; verify Page detail response field allowlist against current backend schema; accessibility/localization and physical-device testing.


## 2026-12-24 — Explore pagination implementation slice

- Added bounded page/limit parameters to native Explore API calls for People discovery/search, Pages discovery, and Shorts search.
- Added backend pagination to authenticated People Search (20 default, max 30), preserving self/block exclusions, minimized public response fields, follow state and contact-based message eligibility. Response now includes page totals and next/previous metadata.
- Added backend pagination to Shorts search (20 default, max 30) with `skip`, `countDocuments`, and `hasMore` metadata. Search remains restricted to approved Shorts and retains escaped caption/username matching and hashtag matching.
- Added native ViewModel page state, deduplicated append behavior, and an explicit Load more control for Explore.
- Updated People Search security test mocks for the pagination query/count calls.
- CI for the pagination commits is pending; compile/test success is not yet claimed. Review backend query syntax and endpoint pagination contract against CI before treating this slice as complete.
- Current UI uses a manual Load more action, not automatic infinite scroll. Further tests are required for exact-last-page behavior, changing queries while load-more is in flight, duplicate records, and device accessibility.


## 2026-12-25 — Explore pagination verification and hardening

- Confirmed CI for commit `2a13637fa8af121fcc5ca50b8c2cef8d118ca2f7`: Android debug compile, backend/page tests and language tests all passed. This commit fixed the Shorts search controller syntax after the earlier pagination edit.
- Added explicit `hasMore` parsing from server pagination metadata to the native Explore result wrapper for People discovery, People search, Pages discovery and Shorts search. The ViewModel now prefers server metadata over guessing from the number of returned items, avoiding a spurious extra Load more on an exact final page.
- Reset tab-specific Explore results when switching tabs and added an assertion for People Search pagination metadata.
- CI for commits after `2a13637` is pending; these additional changes are not yet verified by the successful run above.
- Remaining: verify the new native pagination metadata wiring with CI; implement automated Shorts pagination/controller tests; test query/tab changes while Load more is running; consider automatic scroll-triggered loading (current UI is explicit Load more); accessibility/localization, web regression and physical-device tests.


## 2026-12-25 — Shorts search regression coverage

- Added `tests/shorts-search.pagination.test.js` to cover Shorts search pagination bounds, skip/limit values, `hasMore` response metadata, approved-only filtering, regex escaping, and invalid keyword lengths.
- Updated the native Android CI workflow to run the new test and syntax-check `controllers/shortVideoController.js` whenever Shorts search files change.
- Latest previously verified branch commit `d133255ba334652fdab3702694aa778d7aefa20b` passed Android debug compile, configured backend security/API checks, Page tests and language tests.
- CI for the new Shorts regression tests and subsequent workflow update is queued; do not claim this test suite passed until the run completes.
- Explore remains incomplete pending end-to-end validation of Page and Short navigation, search query race conditions, pagination, accessibility/localization, and physical-device testing.


## 2026-12-25 — Explore query debounce loading-state fix

- Updated `NativeExploreViewModel.setQuery` to cancel the previous debounce/search job and advance the request generation before resetting results. The screen now enters a loading state immediately for valid search input while the debounce runs, instead of briefly showing an empty-results message before the request starts.
- Captures the selected tab for the debounced request so a tab switch cannot cause the pending query to run against a different tab using stale assumptions.
- The immediately preceding commit `748c6935e1ba1234a12b422527f344f207b9e74d` passed Android debug compile, backend/API checks, Page tests and language tests. CI for current commit `3f36af0662573badff83130b5265a0d132653859` is currently running; no result claimed yet.
- Device validation remains outstanding. This does not establish native parity or completion of Search/Explore.


## 2026-12-25 — Registration email OTP rollout policy

- Current registration remains OTP-free by default. `EMAIL_OTP_REQUIRED_ON_REGISTER` is only enabled when its value is exactly `true`; unset or any other value leaves registration and login without OTP enforcement.
- Added the future-required branch: when enabled, registration sends the existing hashed, expiring email OTP and returns `requiresEmailVerification` without issuing a session. The web registration page now displays the OTP entry section for that response.
- In future required mode, login rejects unverified accounts until they complete OTP. Successful OTP verification creates the wallet and calls the idempotent welcome-coin award service.
- If OTP delivery fails in required mode, the just-created account is deleted and registration returns a service-unavailable response rather than leaving an inaccessible unverified account.
- Added `tests/registration-otp-policy.test.js` and wired it into the native/backend CI workflow. These tests and the current Android/backend changes are pending CI.
- Current intended production setting: leave `EMAIL_OTP_REQUIRED_ON_REGISTER` unset or set it to `false`. When 2Chat is ready to make OTP mandatory later, set it to `true` in the deployment environment; no code change should be needed for the policy switch.

- Extended the future OTP-required path to the web login page: when the API responds with `requiresEmailVerification`, the login UI exposes code verification and resend actions. Added assertions for these controls to `tests/registration-otp-policy.test.js` and included `public/login.html` in CI path filters.
- Native login OTP UI is not yet implemented; because the policy flag remains disabled by default, current native registration/login behavior is unaffected. Before enabling mandatory OTP globally, native login verification support must also be completed and tested.


## 2026-12-25 — Native login OTP UI and Explore API contract review

- Added native API calls for `/api/auth/verify-email-otp` and `/api/auth/resend-email-otp`, including parsing `requiresEmailVerification` and email from the future OTP-required login response.
- Native authentication screen now exposes a 6-digit email OTP input, verify and resend actions when the backend reports `requiresEmailVerification`. Successful verification stores the native session, loads the profile and syncs FCM. Normal registration/login remains unchanged while the environment flag is disabled.
- Native registration UI also handles the future OTP-required registration response; the default path still signs in directly.
- Added a regression assertion for native OTP API/UI wiring in `tests/registration-otp-policy.test.js`.
- Explore review found and fixed a Page badge contract mismatch: discovery API returns `pageVerified`, while the native Page detail previously checked `verifiedBadgeActive`.
- Confirmed Pages discovery pagination derives `hasMore` from server `pagination.page` and `pagination.pages`; People and Shorts use their own response pagination fields. Query debounce and generation checks remain in place.
- CI for earlier native OTP API/UI commits passed backend/API, page and language jobs; Android debug compilation was still running at last check. Current follow-up commit `3bd3448ffedb13939fa3ea5c6b01fb0bded3684b` adds the native OTP regression test and is pending CI. No device/emulator runtime test has been performed.
- Mandatory OTP must remain disabled until current tests pass and a real native registration/login/verify/resend journey is tested on a device. PR #117 remains Draft and unmerged.


## 2026-12-25 — Native Pages owner-management first slice

- Added a dedicated native **My Pages** destination and dashboard entry. This is separate from the existing Explore Pages discovery and public Page-detail flow; those existing flows were preserved.
- Added authenticated API calls for the existing `GET /api/pages/mine`, `POST /api/pages`, `PATCH /api/pages/:pageId` and `DELETE /api/pages/:pageId` contracts. No backend route or ownership rule was changed.
- Added a Pages ViewModel with loading/error/success state, request-generation protection for list loads, session-generation guards for mutations, and refresh after successful create/update/delete.
- Added an owner screen showing Page ownership count/limit, current Pages, follower counts, status and verification status. The first form supports create and edit of Page name, username, category and description; delete requires a confirmation dialog.
- Client-side Page identity validation mirrors the backend's current name/category/handle length, character and reserved-handle rules. The backend remains authoritative and still enforces the five-Page limit, ownership checks, unique handles and validation.
- Added JVM tests for valid/invalid Page identity inputs. The new destination is included in the existing route round-trip test.
- This is a partial owner-management slice, not complete Pages parity. Page avatar/cover upload, contact/social/action-button editing, follower and Page-block management, insights/analytics, Page verification/payment, Page notifications and Page-post management remain outstanding. Admin moderation remains on the existing secure admin surface.
- Android compile/unit tests, backend checks, Page tests and language tests have been queued for the latest implementation commit. Do not call this slice validated until the latest-head Android compile/unit-test job succeeds.
- PR #117 remains Draft and unmerged. The production WebView launcher remains unchanged. No release APK/AAB has been built.

- Follow-up: added authenticated multipart Page avatar/cover upload through the existing `POST /api/pages/:pageId/media/:field` endpoint. The native client restricts the field to avatar/cover, accepts JPEG/PNG/WebP, caps the in-memory payload at 5 MiB, closes the selected content stream and keeps the existing server-side image validation and stores the resulting media in private Backblaze B2.
- The owner list now displays HTTPS Page avatar/cover URLs and exposes separate Change avatar / Change cover actions. This image-upload follow-up is awaiting a fresh latest-head Android compile and device validation.

- Follow-up: connected the existing owner-authenticated `GET /api/page-social/:pageId/insights` endpoint to the native Pages screen. Owners can expand per-Page totals for followers, follower growth over 30 days, published posts, likes, comments and shares. Request/session generation guards prevent stale insight responses from appearing after switching Pages or signing out.
- Insights are aggregate metrics only; no new analytics or tracking data was introduced. This follow-up is pending latest-head Android CI and physical-device validation.


- Follow-up: added native owner-only Page follower management using the existing `GET /api/pages/:pageId/followers` contract. The owner screen can load and inspect the latest 25 followers and total follower count for each owned Page. Requests are session/generation guarded and the backend remains authoritative for ownership. This is read-only follower inspection; Page-specific block/unblock controls and pagination UI remain outstanding. Latest-head CI must pass before this is considered compile-validated; device validation is still required.


- Follow-up: native Page owner management now includes Page-specific blocked-user listing and block/unblock actions through the existing owner-authenticated routes. Blocking is scoped to the Page (not the user's whole 2Chat account); the existing backend removes that user's Page follow when a block is applied. The native UI exposes block actions beside listed followers and an explicit blocked-users section with unblock controls. Backend ownership checks remain authoritative. Latest-head CI and device validation are still required.

## 2026-12-25 — Native Stories/Status and Friends lifecycle review

- Reviewed the current native Stories/Status and Friends implementations against their existing API routes and controller contracts.
- Stories currently supports loading active statuses, publishing text status, selecting photo/video media, opening a grouped status viewer, previous/next navigation, and sending authenticated view receipts. This is still partial: audience/privacy controls, replies/reactions, complete upload lifecycle and media validation parity, expiry UX, and full viewer interactions are not established.
- Hardened the native status-view receipt coroutine so unexpected transport exceptions are handled without crashing the Stories screen; coroutine cancellation is still rethrown and stale account-session errors cannot update a cleared screen.
- Friends currently supports friends and request lists, send/accept/reject, follow/unfollow, people search, follower/following lists, and blocked-user listing/unblock. Search is manually initiated in the current screen; pagination, richer profile/navigation actions, complete privacy behavior and broader request/block concurrency validation remain outstanding.
- Verified current API wiring for status retrieval, protected view receipts, friend list, people search and blocked-user endpoints. The existing backend protects status view receipts and derives the viewer identity from the authenticated user.
- Latest-head CI for commit `7e9265b2637d92913e28d3f98dc38be0599a10d2` passed Android debug Kotlin/resource compilation, native API/backend authorization checks, language validation, dependency security audit, Goals, Intent Network, Referral, Earn, Pages and Admin Center tests.
- CI is compile/configured-test evidence only. Stories/Friends still require physical-device and emulator testing, including media picker cancellation, upload failures, offline transitions, account switching, accessibility and localization.
- PR #117 remains Draft and unmerged. The legacy WebView launcher remains the production launcher; no launcher switch, release APK/AAB build or publication is included.

- Follow-up hardening: the native Stories media picker now reports the actual media-preparation failure instead of replacing it with a generic empty-status validation message. A JVM regression test covers this state. Latest-head CI for commit `59e649bd07d3f626c386cc930c65bdf2750cfd38` passed Android debug compilation and native API/backend authorization checks; companion workflows for language, dependency security, Goals, Intent Network, Referral, Earn, Pages and Admin Center also passed. This is CI evidence, not physical-device validation.


## 2026-12-25 — Notification routing foundation and latest-head CI

- Added an Android-independent notification intent parser for the FCM payloads currently emitted by the Android messaging service and the persisted notification types used by the WebView notification UI.
- The parser validates caller/Page usernames, call IDs and MongoDB ObjectIds before producing typed targets. It recognizes incoming calls, Page posts, Page follows/likes/comments, missed calls, post likes/comments/replies and generic notification-center fallback.
- Added JVM tests for the supported payloads, malformed identifiers, missing fields and unknown notification types.
- Important limitation: this is parser/test coverage only. It is not yet connected to NativeShellActivity or NativeNavigationHost. Native public Page detail, Post detail and incoming-call/WebRTC destinations are not complete, so FCM PendingIntents must continue targeting the existing MainActivity until the corresponding native flows are implemented and validated. Do not redirect notifications to NativeShellActivity yet.
- Latest PR head at this review: `d86915661d78afefed9d93691139ebfcec852d79`. The pull-request workflow run `51820031214` completed successfully. Its Android job ran `:app:compileDebugKotlin :app:processDebugResources :app:testDebugUnitTest`; the configured native API/backend authorization job also passed. The companion Goals, Earn, Referral, Intent Network, Language, Admin Center, Dependency Security and Pages workflows for this head also completed successfully.
- This is CI evidence only. No emulator or physical-device runtime validation has been established by these runs.
- PR #117 remains Draft, open and unmerged. The production launcher remains the legacy `com.sunusimusa.twochat.MainActivity`. No release APK/AAB was built and no Play Store publication was performed.
