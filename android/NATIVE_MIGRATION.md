# 2Chat Native Android Migration

## Goal and safety rules

Move the Android UI gradually from the existing WebView shell to Kotlin + Jetpack Compose without disrupting the published app.

- Keep `MainActivity` and its launcher intent filter unchanged until native feature parity and release validation are complete.
- Keep the native shell as a non-launcher activity during this foundation phase.
- Do not change production data or unrelated backend contracts.
- Reuse the existing Node.js/Express APIs, MongoDB, private Backblaze B2 media storage, and Firebase services. Cloudinary is retained only for controlled legacy-media migration and compatibility until verification is complete.
- Migrate one feature at a time; validate API authorization, lifecycle, permissions, accessibility, offline behavior, and error states.
- Do not merge this draft, switch the launcher, create a release AAB, or publish until all release gates are satisfied.

## Target architecture

- UI: Kotlin, Jetpack Compose, Material 3.
- Navigation: Navigation Compose (not yet introduced).
- State: ViewModels and lifecycle-aware state collection. The current shell still owns substantial screen and request state in `NativeShellActivity`; this is a required refactor before production.
- Networking: centralized API endpoint configuration exists in `NativeApiConfig`; the API methods still use `HttpURLConnection` and need a typed client, centralized auth/error handling, and deliberate retry policy.
- Persistence: encrypted session-token storage. Room is not introduced; do not add offline persistence without a defined consistency model.
- Media: existing private-chat image and voice upload contracts. Group media remains disabled in native UI.
- Push: retain Firebase Cloud Messaging; native notification routing remains future work.

## Implemented native foundation

- `NativeShellActivity` is a separate non-launcher Compose activity. The existing WebView `MainActivity` remains the launcher.
- Native login and registration use the existing authentication endpoints; stored sessions are restored by validating the token against the profile endpoint.
- Session tokens are encrypted at rest:
  - API 23+: AES-GCM with an Android Keystore AES key.
  - API 21-22: AES-GCM with a random AES key wrapped by an Android Keystore RSA key pair.
  - Sign-out clears encrypted preferences and associated key aliases.
  - Both paths still require real-device validation and security review.
- Native home/profile landing screen.
- Private chat list and conversation loading, cursor-based older-message pagination, text send, replies, reactions, delivery/read labels, and delete-for-me/delete-for-everyone with confirmation and result feedback.
- Private-chat photo selection/upload with JPEG, PNG, WebP, and GIF checks and a 10 MB client-side limit.
- Private-chat voice recording/upload/playback with a two-minute and 10 MB client-side limit.
- Leaving a private conversation cancels any unfinished voice recording and its two-minute timer; it does not upload a partial recording.
- Native group list through authenticated `GET /api/groups/mine`.
- Native group text conversation through protected group-message read/send endpoints; latest 50 messages and older-history cursor pagination are implemented. Native group chat remains text-only.
- Centralized API base URL configuration: all native API requests now use `NativeApiConfig.baseUrl`. The default remains the existing HTTPS production API host; Gradle property `TWOCHAT_API_BASE_URL` can override it for a build. The configuration rejects non-HTTPS URLs, credentials, query strings, and fragments. Each request also validates HTTPS and the configured host/port, and automatic redirects are disabled.
- Session restore no longer creates a replacement AES key when the stored Keystore key is missing; it treats the session as unavailable so a fresh key cannot silently mask key loss.
- Added JUnit tests for native API URL validation (HTTPS requirement, malformed/missing host, credentials, query/fragment rejection, and valid base URLs). The Android CI workflow runs `testDebugUnitTest` as well as the debug compile; the updated workflow passed.
- Replaced deprecated Compose `Divider` calls with `HorizontalDivider` and documented the intentionally deprecated Android 5.x Keystore RSA compatibility API.
- Conversation composer, reply target, delete confirmation, and action-feedback state are now keyed to the active receiver, preventing a draft or pending action from leaking into another chat when switching conversations.
- Native private-chat media playback accepts HTTPS URLs only from the exact `res.cloudinary.com` host or a Backblaze B2 delivery host ending in `.backblazeb2.com`, with no credentials, fragments, or non-default ports.

## WebView native bridge security

- Removed the legacy `addJavascriptInterface` bridge for contacts, call audio controls, microphone permission, and voice recording. The previous interface was callable from any frame in the WebView.
- The replacement uses AndroidX WebKit `WebMessageListener` and a document-start adapter, registered before the first page navigation and restricted to the exact HTTPS app origin.
- Native message handling independently verifies the source origin and requires `isMainFrame=true`; malformed, oversized, unknown-action, untrusted-origin, and subframe messages are rejected.
- The JavaScript compatibility adapter exposes only the existing required voice/contacts methods and is installed only in the top-level trusted-origin document. Native functionality fails closed if the required WebView features are unavailable; web/browser fallbacks must be verified on supported devices.
- WebView local-file hardening: disabled `file://` access because the app UI is served from its trusted HTTPS origin and repository search found no app dependency on local file URLs. Kept `content://` access for selected user content, explicitly disabled file-origin cross-access, prohibited mixed HTTP/HTTPS content, and enabled Safe Browsing on Android 8.0+.
- The offline page no longer calls a JavaScript native bridge to retry; it navigates directly to the app home route.
- On Android 5.x/6.x, the legacy URL override callback cannot identify subframes. External navigation is therefore blocked in that callback; the newer callback opens external HTTP(S) URLs only for main-frame navigation.
- Unit tests cover exact origin and main-frame policy, including lookalike hosts, insecure schemes, invalid ports, credentials, paths, malformed origins, and subframes. This does not replace runtime testing against actual Android System WebView versions.
- Native voice-recorder error callbacks now encode messages with `JSONObject.quote` instead of manual JavaScript string escaping, preventing malformed callback source if an exception message contains unusual control characters.
- Remaining review items: verify permission prompts and media capture origin behavior on devices; exercise contacts, call speaker routing, microphone permission, and voice recording end-to-end; assess XSS exposure separately because a compromised trusted main-frame page can still invoke the bridge.

## Backend security work supporting native groups

- Group-message routes require authentication, and handlers enforce group membership. Edit/delete/pin permissions are restricted to the appropriate sender/owner/admin roles.
- Group-message uploads now validate actual file signatures against the supported media allowlist and reject empty, malformed, or declared/detected MIME mismatches. This does not enable native group media; native group UI remains text-only.
- Legacy group discovery/read responses were narrowed to allowlisted summaries. Private groups are visible only to their members/owners in the relevant discovery flow; non-members cannot fetch a private group by ID.
- Public group summaries do not expose member lists, admin lists, invite codes, or other private document fields.
- The legacy group discovery JavaScript now escapes user-controlled group names/descriptions and validates avatar URL schemes before rendering.
- Automated tests cover membership helpers, pagination, upload signatures, public summary allowlists, and private-group filtering. The CI workflow also checks `public/js/groups.js` syntax.
- These changes are on the draft feature branch and have not been merged into production.

## Validation status

- Secure WebView bridge changes through commit `5b311626497f0d696b0e131d16ac3bee24155544` passed GitHub Actions run `50659110798`: Android debug compilation and backend group API security tests both succeeded.
- The follow-up legacy-navigation hardening is in commit `40a17b404c8a2463d94c1fcadeeee6d292a31543`; its CI run must complete before this change is treated as validated.
- Workflow run 50651081448 passed on retry for the voice-recording lifecycle fix: Android Debug Kotlin/resource compilation, `testDebugUnitTest`, and backend group API security tests all succeeded. The initial Android attempt failed before compilation while resolving the Kotlin Compose Gradle plugin; retry succeeded without source changes.
- Latest foundation validation: commit `8a09136081b7d1ed6381fc2410ba80fda91a107b` passed GitHub Actions run `50790177664`. Both Android debug compilation and backend group API privacy/authorization tests succeeded. The earlier `InputStream` compilation failure is resolved. This remains CI-only validation, not device or release validation.
- This CI validates compilation and selected backend tests only. It does not prove app runtime behavior, device compatibility, release signing, or Play Store readiness.
- Pull request #116 remains open and draft. The production `main` branch and WebView launcher remain unchanged.
- No release APK/AAB has been built or uploaded as part of this migration.

## Additional security and architecture audit notes

- The native API client validates every request against the configured HTTPS host and disables automatic redirects. It still uses blocking `HttpURLConnection`; active connections are tracked and disconnected during Activity teardown. Connection registration and teardown are now coordinated under one lock: a connection created concurrently with cancellation is rejected rather than registered after the cancellation snapshot. Requests receive a default 30-second read timeout, with endpoint-specific values retained where configured. Runtime lifecycle behavior still requires real-device testing.
- Native API request ownership is now scoped to a monotonically increasing per-Activity session ID. Every Activity network task captures its session ID before entering the executor; the API client propagates it through a worker `ThreadLocal`, registers connections only when that exact session remains active, and cancels only connections owned by the destroying Activity. This prevents a delayed task from an older Activity from registering into a newer Activity's session. GitHub Actions run `50794043397` passed Android debug compilation and backend group API security tests for the combined session-scoping change. Runtime race/cancellation behavior still requires device testing.
- All native API JSON responses now pass through `NativeResponseBodyReader`, which caps bodies at 2 MiB and closes the input stream. Unit tests cover null/UTF-8 bodies, the exact size boundary, oversized responses, and stream closure. The limit must be revisited if future endpoints legitimately return larger JSON payloads.
- `NativeShellActivity` still contains roughly 1,000 lines of authentication, chat/group state, request orchestration, and UI composition. Refactor this incrementally into repositories and lifecycle-aware ViewModels, preserving request identity checks and account-switch cleanup.
- The manifest still sets app-wide `usesCleartextTraffic=true`. Do not flip this globally until the legacy WebView and all media/socket endpoints have been audited; native API calls themselves require HTTPS. Remove the broad allowance only when all legacy dependencies are confirmed compatible.
- WebView `file://` access and file-origin cross-access are disabled; `content://` access remains enabled for user-selected media. Mixed content is blocked. These settings need end-to-end validation with the legacy upload/file chooser flows before release.
- No real-device runtime validation has been performed by CI. Device tests remain a separate release gate.


- Native session username reads now fail closed on malformed or partially restored SharedPreferences values instead of allowing a type mismatch to crash Activity startup. Commit `d4aa020b2618aee299460b19e74fd7b480792c24` passed GitHub Actions run `50810355033`: Android debug compilation and backend group API privacy/authorization tests both succeeded.
- Logout currently invalidates account-scoped UI callbacks and clears local credentials, but it does not cancel every already-submitted authenticated operation independently of the Activity request session. A request already accepted by the server may still complete after local sign-out. Treat this as a known lifecycle/security review item; do not claim server-side cancellation or transactional logout. Any future cancellation design must preserve the Activity request session so a subsequent sign-in can still issue requests.

## Required work before production

1. Refactor Activity-owned state and network operations into lifecycle-aware ViewModels/repositories; remove manual request-ID/state plumbing only after equivalent stale-response protection is tested.
2. Expand automated tests to cover authentication/session restoration, secure token save/read/clear, message actions, and API error handling. API base URL validation now has initial JUnit coverage.
3. Replace or wrap raw `HttpURLConnection` calls with a maintainable typed API layer, including consistent cancellation, timeouts, parsing, and safe retry semantics. Never automatically retry non-idempotent sends/uploads without an idempotency contract.
4. Add explicit offline/connectivity states and safe retry behavior; avoid duplicate messages after uncertain network failures.
5. Complete private-chat file/video attachment support only after confirming backend contracts and server-side content validation. Do not label arbitrary files as images.
6. Complete group feature parity only with endpoint-level authorization tests; do not enable group photo/voice until its backend contract and upload security are verified.
7. Complete accessibility, screen-reader labels, touch targets, large text, loading/empty/error states, and navigation/back behavior.
8. Test lifecycle cases: rotation, background/foreground, process death, leaving a conversation during upload/recording, permission denial/revocation, and sign-out during requests.
9. Test on real devices/emulators covering API 21, API 22, API 23+, and a current Android release. Verify Keystore behavior, media permissions, audio playback/recording, and network failures.
10. Run a full regression and security review, verify release signing and Play policy requirements, then internal/closed testing and staged rollout.

## Explicit release gates

- Do not change the launcher from WebView to Native until feature parity and all validation gates are complete.
- Do not merge PR #116 or publish based only on a green Debug compile.
- Do not generate a release AAB during this migration foundation phase.

- Documentation commit `4de134680dd985c6cd2f92bc46c65839510b6192` was validated by rerunning only the failed Android job in workflow run `50794825796` (attempt 2). The first attempt could not resolve the Kotlin Compose Gradle plugin before compilation; the retry passed Android debug compilation and unit tests. The backend group API privacy/authorization job also passed. No source changes were made to address the transient plugin-resolution failure.


## Current implementation correction — 2026-12-21

This section supersedes earlier status statements above where they conflict with the actual source tree at commit `d3e29cce8b760d338570916ad6a81a4a387e5cf4`.

- Native group conversation now includes image selection/upload and voice recording/upload/playback in addition to text messages. These features are implemented in `NativeGroupScreens.kt` and wired through `NativeShellActivity.kt`; therefore the earlier statement that native group chat is text-only is stale.
- Native Shorts now includes vertical feed playback, active-page playback control, creator identity, likes, comments, saves, sharing, views, follow actions, and video upload. It is implemented in `NativeShortScreens.kt` and wired through `NativeShellActivity.kt`.
- The Shorts upload path uses the existing `POST /api/shorts/upload` contract and streams multipart video content; the client enforces a 100 MiB upload cap. This must still be tested against real device/network conditions and the production server's configured upload limits.
- Latest commit `d3e29cce8b760d338570916ad6a81a4a387e5cf4` passed GitHub Actions run `50829498067` (workflow conclusion: success). This confirms the configured CI checks only, not runtime/device testing.
- PR #116 remains Draft and unmerged. The production `main` branch remains at `cdd45125c8ec6951d231830c950c6cc4a3e8222c`; the WebView launcher is unchanged.
- The next migration work is a full feature inventory and parity matrix against the existing 2Chat web app, followed by prioritizing native navigation/profile/social feed/notifications/calls and the architecture work (ViewModels, typed API layer, accessibility, offline/lifecycle handling). No launcher switch or release build until the complete parity and validation gates are satisfied.

## Current implementation correction — 2026-12-21 (latest branch state)

This section supersedes older status statements above where they conflict with the current source tree.

- Native group conversations support text, image selection/upload, and voice recording/upload/playback. This replaces the earlier text-only status.
- Native Shorts include vertical playback, likes, comments, saves, sharing, view updates, creator follow actions, and video upload. The upload client currently enforces a 100 MiB limit; production server limits and real-device/network behavior still require verification.
- Native Notifications include an authenticated list, unread presentation, refresh, and mark-as-read action.
- Native Profile is currently read-only. It displays public profile information and owner-only account details through the authenticated profile endpoint. Profile editing and avatar/cover upload are intentionally not claimed as migrated.
- The profile API response now uses an explicit field allowlist. Public responses exclude private account fields; owner responses include only the approved private fields. Passwords, reset tokens, internal flags, and unapproved properties are never serialized. Automated tests cover both public and owner responses.
- Latest validation at commit `913e12dbdb81020c5ab123bbccd4c4c665a3bdcd` passed GitHub Actions run `50844398800`: Android debug compilation, native API profile/group privacy tests, and language tests all succeeded.
- PR #116 remains open, Draft, and unmerged. Production `main` remains unchanged at `cdd45125c8ec6951d231830c950c6cc4a3e8222c`; the existing WebView launcher remains in place.
- Green CI confirms compilation and the listed automated tests only. Real-device testing, API 21/22/23+ compatibility checks, full web/native feature parity, accessibility, offline behavior, lifecycle testing, release signing, and Play Console validation remain outstanding.


## Current implementation correction — 2026-12-21 (notification and session hardening)

This section records the latest verified branch changes and supersedes earlier validation references where newer commits are available.

- Native notification list responses are restricted to `_id`, `text`, `read`, and `createdAt`. The database query selects only those fields, sorts newest first, and serializes through an explicit allowlist. Receiver, sender, email, and internal document fields are not returned to the native client.
- Notification read updates are scoped to both the notification ID and the authenticated user's username. The URL username is not used to determine ownership; the controller derives the receiver from the authenticated request.
- Automated controller tests verify authenticated-user scoping, response field selection, owner-scoped mark-as-read updates, and rejection of missing notification IDs. Serializer tests verify the response allowlist.
- Native session restoration now uses an explicit policy: retain locally stored credentials during temporary network/server failures, but invalidate them when credentials are missing or the server explicitly rejects authentication with HTTP 401/403.
- JUnit tests cover successful profile validation, temporary failures (including unavailable status and HTTP 500/503), authentication rejection, and incomplete local credentials.
- Latest validated PR head at this update: `194245ac3b933658ad63b00a527617354d9699cc`. GitHub Actions run `50847143039` completed successfully: Android Debug Kotlin/resource compilation and `testDebugUnitTest`, plus the selected backend notification/profile/group security tests. Language and Pages tests for the same head also passed (runs `50847143115` and `50847143103`).
- These checks are automated CI only. They do not replace real-device testing of Keystore/session behavior, network transitions, notification navigation, or lifecycle cancellation.
- PR #116 remains Draft and unmerged. Do not merge, change the launcher, or create a release AAB until all release gates above are complete.

## Current implementation correction — 2026-12-21 (multipart upload hardening review)

- Native multipart upload filenames are now normalized before being inserted into `Content-Disposition` headers. The sanitizer removes CR/LF, quotes, path separators, whitespace, and other non-allowlisted characters, limits the output to 100 characters, and falls back to `upload.bin` when no safe name remains.
- The sanitizer is applied to all four native multipart upload paths: group image/voice media, Shorts video, private-chat image, and private-chat voice.
- Unit tests cover header/path character removal, maximum filename length, and safe fallback behavior.
- CI for commit `db0d37ce5cd3543aaf9a8b17ce074fc8f2a87c43` passed: Android compilation and unit tests (run `50848692875`), Pages tests (run `50848692678`), and Language tests (run `50848692849`).
- Backend review confirmed Shorts upload checks the detected file signature using `file-type` after receiving the temporary file, and removes the temporary file in a `finally` block. The upload middleware also applies a 100 MiB file-size limit and uses disk-backed temporary storage.

- Product decision confirmed by the project owner: keep the current Shorts moderation fallback unchanged while a paid AI moderation API key is unavailable. Do not switch uploads to a pending-only workflow or otherwise block creator publishing in this phase. Revisit moderation automation when API funding is available.

- **Open product/security decision:** when AI moderation is disabled, the Shorts controller currently creates new uploads with `moderationStatus: "approved"`. This means they become publicly eligible without a moderation review. This behavior has not been changed; changing it requires an explicit product decision because it affects creator publishing and moderation operations.
- **Open server-side upload review:** the shared private-chat upload middleware currently uses Multer memory storage and permits files up to 100 MiB. Native clients enforce smaller limits, but those client checks are not a substitute for server-side limits. Review compatibility with existing WebView uploads before changing the server limit or storage strategy.
- PR #116 remains Draft and unmerged. The production launcher and `main` branch have not been changed.

## Current implementation correction — 2026-12-21 (private message deletion hardening)

- Private-message "delete for me" now uses a single atomic findOneAndUpdate scoped to the authenticated username as either sender or receiver. The update uses $addToSet so repeated/concurrent requests cannot duplicate the username in deletedForMe.
- "Delete for everyone" now performs an atomic update scoped to both message ID and authenticated sender, and only when the message has not already been deleted. The same update clears message content, attachment metadata, reply previews, and reactions.
- Both deletion endpoints reject malformed MongoDB ObjectId values before querying the database. If the atomic update finds no match, the controller distinguishes a missing message, a non-participant/non-owner request, and an already-deleted message.
- Added tests/message-deletion.security.test.js covering participant-only delete-for-me, rejection of non-participants, sender-only delete-for-everyone, content clearing, and malformed IDs.
- Added a dedicated GitHub Actions workflow .github/workflows/message-deletion-security.yml to run these tests independently.
- Commit fa8421966f32acbf08bd9f6806e086ac7c81a245 passed the private-message deletion security workflow (run 50853416874), Android debug compilation/unit tests and native API backend checks (run 50853416822), Pages tests (run 50853416789), and Language tests (run 50853416729).
- These are automated CI checks only. They do not replace runtime verification against MongoDB or end-to-end testing with two real user accounts.
- Upload review remains open: the shared private-chat Multer middleware uses memory storage and accepts up to 100 MiB. No global limit was changed because the legacy WebView upload contract and actual frontend media constraints must be verified first. Client-side 10 MiB limits in the native app do not protect the server from oversized requests.
- PR #116 remains Draft and unmerged; production main and the WebView launcher remain unchanged.


## Current implementation correction — 2026-12-21 (server-side media signature validation)

- Private chat image uploads pass through server-side file-signature validation before the controller streams the buffer to private Backblaze B2 storage. The allowlist is JPEG, PNG, WebP, and GIF, and the detected MIME must match the multipart-declared MIME.
- Private voice uploads validate detected audio signatures before Backblaze B2 upload. Supported signatures are WebM, MP4/M4A, OGG, MPEG audio, and WAV variants; the detected MIME must match the declared MIME.
- Post media uploads now validate actual file signatures and require the detected MIME to match the declared MIME. The validator accepts detected image/* and video/* formats supported by file-type. Text-only posts remain valid and do not require an uploaded file.
- The shared Multer middleware's existing 100 MiB file-size cap and legacy MIME pre-filter were not changed, preserving existing WebView upload size behavior. The MIME pre-filter is only an early filter; the new signature validation is the security check.
- Added focused tests for valid and disguised private chat image/voice payloads, MIME mismatches, text-only post compatibility, and invalid post media.
- These tests exercise middleware behavior with representative byte signatures; they do not prove Cloudinary integration, every browser/device codec, or live multipart limits. Test results must be checked for the exact latest commit before merge.


## Current implementation correction — 2026-12-23 (native FCM and profile editing)

- Native sign-in, registration, and restored sessions now synchronize the Firebase Cloud Messaging token through the authenticated `POST /api/auth/fcm-token` endpoint. Token refresh is bridged to the native shell using the existing `com.sunusimusa.twochat.FCM_TOKEN_REFRESHED` broadcast action; the receiver is unregistered with the Activity lifecycle.
- Android 13+ notification permission is requested by the native shell. Permission denial does not block authentication or the rest of the app.
- Native Profile now supports editing username and bio. Save uses the existing authenticated `PUT /api/auth/profile` contract; bio is limited to 500 characters and server validation remains authoritative. Successful saves refresh the displayed profile state and errors are surfaced in the screen.
- GitHub Actions run `51269099435` passed both configured jobs for commit `6a050e030e1fa8f43a36ed5e3f19a9d838ff729b`: Android debug Kotlin/resource compilation and the selected backend profile/notification/group privacy and authorization tests.
- This is CI validation only. FCM delivery, Android notification permission behavior, token refresh across process/device lifecycle, and profile editing still require end-to-end testing on real devices with authenticated test accounts.
- The existing WebView `MainActivity` remains the production launcher. Incoming-call and Pages notification routing is deliberately not redirected to the incomplete native shell. PR #117 remains Draft and unmerged; do not switch the launcher or create a release AAB until feature parity and all release gates are complete.


## Current implementation correction — 2026-12-23 (profile validation)

- Native profile username validation is centralized in `NativeProfileValidation` and mirrors the server's 3–30 character allowlist: alphanumeric first/last characters, with letters, numbers, dots, underscores, and hyphens permitted internally.
- The Profile screen uses the shared validator to disable invalid saves and display the input rule before the request reaches the API.
- Added JVM unit tests for valid names, minimum/maximum lengths, invalid boundary characters, disallowed characters, whitespace trimming, and blank input. The workflow triggered for the initial test commit is run `51273987732`; it must be confirmed against the final branch head before this change is considered validated.
- The prior username-validation-only commit `6cb32e829697f1e7ac1d93556a7ef8e7b05a386c` passed run `51272975028` (Android debug compile and selected backend tests). The new shared validator and unit tests are additional coverage and remain pending final-head CI at the time of this note.


## Native profile completion update — 2026-12-23

- Native Profile now supports editing username and bio through the existing authenticated profile endpoint. Username validation matches the backend's 3–30 character rule and permitted character set; bio input is capped at 500 characters.
- Avatar and cover selection now uploads JPEG, PNG, or WebP images to the existing authenticated `/api/auth/avatar` and `/api/auth/cover` endpoints. The client enforces a 5 MiB read limit; server middleware validates both MIME declaration and file signature.
- The native Profile screen renders the current avatar and cover using Coil. Remote profile images are loaded only when their URL is HTTPS, has no credentials or fragment, and uses the exact `res.cloudinary.com` host or a trusted Backblaze B2 delivery host. Missing or rejected image URLs fall back to a generated initial and a neutral cover area.
- Backend upload response contracts were checked against `controllers/authController.js`: avatar uploads return `success` and `avatar`; cover uploads return `success` and `cover`.
- Workflow run `51277801738` passed after retrying the Android job: Android debug Kotlin/resource compilation succeeded and the backend privacy, authorization, group response, and upload-signature tests succeeded. The first Android attempt was blocked by Maven Central HTTP 429 while resolving JUnit; retry passed without source changes.
- This remains CI validation only. Avatar/cover picker behavior, Coil rendering, upload lifecycle, accessibility, and network failure behavior still require emulator and physical-device testing. The WebView launcher remains unchanged and this PR remains draft.

## Verified native profile and FCM CI — 2026-12-23

- Fixed the native Profile Compose compilation failure by importing Material 3 `Surface` in `NativeProfileScreen.kt`.
- Confirmed the native FCM refresh broadcast action matches the existing `MyFirebaseMessagingService` action constant, and the native receiver is registered as not exported on Android 13+ and unregistered with the Activity lifecycle.
- Rechecked the backend contracts: `POST /api/auth/fcm-token` is protected by authentication; `PUT /api/auth/profile` enforces the same 3–30 character username rule and 500-character bio limit; avatar and cover routes use authenticated upload middleware and signature validation.
- Final PR head `2456e1751b7563999b6b6b0e6289284f51580b6f` passed GitHub Actions run `51280342109`: Android debug Kotlin/resource compilation and unit tests passed, and the configured backend privacy/authorization/group/upload-signature tests passed.
- PR #117 description now records the delivered scope and verified CI result. PR #117 remains Draft and unmerged.
- Remaining work is end-to-end validation on emulator and physical Android device: sign-in/session restore, FCM delivery/token refresh, notification permission, profile editing, avatar/cover picker and upload, and remote image rendering. Do not change the WebView production launcher, notification PendingIntent destinations, or incoming-call routing until native navigation/deep-link parity is implemented and tested.
