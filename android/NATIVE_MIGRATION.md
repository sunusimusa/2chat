# 2Chat Native Android Migration

## Goal and safety rules

Move the Android UI gradually from the existing WebView shell to Kotlin + Jetpack Compose without disrupting the published app.

- Keep `MainActivity` and its launcher intent filter unchanged until native feature parity and release validation are complete.
- Keep the native shell as a non-launcher activity during this foundation phase.
- Do not change production data or unrelated backend contracts.
- Reuse the existing Node.js/Express APIs, MongoDB, Cloudinary, and Firebase services.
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
- Native private-chat media playback now accepts HTTPS URLs only from the exact `res.cloudinary.com` host (default HTTPS port only), rather than any Cloudinary subdomain.

## Backend security work supporting native groups

- Group-message routes require authentication, and handlers enforce group membership. Edit/delete/pin permissions are restricted to the appropriate sender/owner/admin roles.
- Group-message uploads now validate actual file signatures against the supported media allowlist and reject empty, malformed, or declared/detected MIME mismatches. This does not enable native group media; native group UI remains text-only.
- Legacy group discovery/read responses were narrowed to allowlisted summaries. Private groups are visible only to their members/owners in the relevant discovery flow; non-members cannot fetch a private group by ID.
- Public group summaries do not expose member lists, admin lists, invite codes, or other private document fields.
- The legacy group discovery JavaScript now escapes user-controlled group names/descriptions and validates avatar URL schemes before rendering.
- Automated tests cover membership helpers, pagination, upload signatures, public summary allowlists, and private-group filtering. The CI workflow also checks `public/js/groups.js` syntax.
- These changes are on the draft feature branch and have not been merged into production.

## Validation status

- Workflow run 50650728329 passed Android Debug compilation and backend security tests for the prior revision. Workflow run 50651081448 passed backend tests but its Android job failed before compilation while resolving the Kotlin Compose Gradle plugin; the failed Android job has been retried. Confirm the retry result before treating the current revision as compile/test validated.
- This CI validates compilation and selected backend tests only. It does not prove app runtime behavior, device compatibility, release signing, or Play Store readiness.
- Pull request #116 remains open and draft. The production `main` branch and WebView launcher remain unchanged.
- No release APK/AAB has been built or uploaded as part of this migration.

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
