# 2Chat Native Android Migration

## Goal

Move the Android user interface from the current WebView shell to a fully native Kotlin + Jetpack Compose application without disrupting the currently published 2Chat release.

## Safety rules

- Keep `MainActivity` and its current launcher intent filter unchanged until native feature parity and release validation are complete.
- Build native screens alongside the existing app, behind a non-launcher activity during the foundation phase.
- Do not change backend contracts, authentication semantics, database schemas, or production data as part of UI migration unless a separately reviewed backend change is required.
- Reuse the existing Node.js/Express APIs, MongoDB persistence, Cloudinary media storage, and Firebase project where appropriate.
- Migrate one feature at a time and verify API, lifecycle, permission, accessibility, offline, and error states before switching entry points.
- Do not merge this draft foundation into production, switch the launcher, or publish until feature parity and release validation are complete.

## Target architecture

- UI: Kotlin + Jetpack Compose + Material 3.
- Navigation: Navigation Compose (to be introduced with the first complete screen flow).
- State: ViewModels and lifecycle-aware state collection; the current foundation still has Activity-owned state and must be refactored/reviewed before production.
- Networking: typed API client with centralized authentication, timeout, retry, and error handling.
- Persistence: encrypted session-token storage; Room only for explicitly approved offline data.
- Media: native Android camera/audio/video APIs and the existing Cloudinary upload flow.
- Push: retain Firebase Cloud Messaging and migrate notification routing to native destinations.

## Migration sequence

1. Foundation: Compose shell, theme, navigation conventions, build configuration, and API client boundary.
2. Authentication: login, registration, token lifecycle, secure session storage.
3. Core messaging: conversations, private/group messages, pagination, send/retry, replies, reactions, deletion, photo sharing, voice notes, and file sharing.
4. Social: home, profiles, friends, pages, notifications, and Shorts.
5. Calls and device integration: microphone, camera, contacts, call lifecycle, and push navigation.
6. Offline and resilience: connectivity state, cached read-only content where safe, retry queues for idempotent operations, and clear failure states.
7. Release migration: feature-parity checklist, regression/security review, internal testing, closed testing, staged rollout.

## Current foundation scope

- Adds a non-launcher `NativeShellActivity` using Compose; the existing WebView `MainActivity` remains the launcher.
- Implements native login and registration against the existing authentication endpoints.
- Restores authenticated sessions by validating the stored token against the profile endpoint.
- API 23+: session tokens are encrypted with Android Keystore AES-GCM.
- API 21-22: session tokens are encrypted with AES-GCM using a random AES key; that AES key is wrapped with an Android Keystore RSA key pair. This implementation has been added but still requires API 21/22 device validation and security review before it can be treated as production-ready.
- Signing out clears the encrypted token, IV, username, and associated Android Keystore AES/RSA key aliases.
- Adds a native home/profile landing screen.
- Adds native chat-list and conversation loading with cursor-based older-message pagination, text sending, delivery/read labels, and emoji reactions.
- Adds photo selection/upload through the existing message API, with JPEG, PNG, WebP, and GIF MIME checks and a 10 MB client-side limit.
- Adds voice recording/upload/playback, with a two-minute and 10 MB client-side limit.
- Adds reply context for text, photo, and voice messages.
- Adds delete-for-me and delete-for-everyone actions.
- The native conversation UI now displays reaction success/failure feedback and asks for confirmation before delete-for-me or delete-for-everyone actions. These flows still require runtime/device testing.
- The current conversation UI still requires review for file attachments, group-chat parity, and complete confirmation/error handling across all actions.
- The native shell remains a development foundation, not a user-ready replacement for the published WebView app.

## Validation status and remaining work

- GitHub Actions compiles Android debug Kotlin sources and Android resources. This is compile validation only; it does not prove runtime behavior or produce a release APK/AAB.
- Re-run CI after every code change and inspect the individual task results.
- Run automated unit and API-contract tests for authentication, session restoration, pagination, sending, photo upload, voice upload, replies, reactions, and deletion.
- Install and launch the native shell on real Android devices, including API 21, API 22, API 23, and a modern Android version.
- Verify secure token save/read/clear and key-loss/reinstall behavior on API 21/22 and API 23+.
- Verify the existing WebView launcher remains unchanged.
- Verify the hardcoded API base URL and production endpoint availability; move environment configuration behind a reviewed configuration boundary before release.
- Test lifecycle behavior: rotation, background/foreground, process death, leaving a conversation during upload/recording, and permission denial/revocation.
- Complete file attachments, group messaging parity, accessibility, offline behavior, error states, and all remaining social/call/notification features before considering launcher migration.
- Do not switch the launcher, merge this draft foundation, create a release AAB, or publish until the required validation is complete.

## Group-chat API security gate (review finding)

Native group-chat integration is blocked until the existing group discovery/read APIs are reviewed and a safe contract is approved. The current code review found:

- `GET /api/groups/all` is registered without the authentication middleware and its controller returns every group document, including private-group metadata, member usernames, admin usernames, and invite codes. The existing web groups page consumes this endpoint, so changing its behavior requires a compatibility review.
- `GET /api/groups/:id` is also registered without authentication or membership checks and returns the group document directly.
- `GET /api/groups/invite/:inviteCode` is public and returns the full group document after invite-code lookup. The response should be narrowed to the minimum invitation-preview fields and must not expose member/admin lists or other private metadata.
- Group-message routes are protected by authentication middleware. A follow-up controller review confirmed membership checks for read, send, edit, react, seen, pin, unpin, and delete handlers. Delete is limited to the message sender, group owner, or admin; edit is limited to the message sender; pin/unpin are limited to the group owner or admins.
- The group-message upload middleware still trusts the client-provided MIME prefix (`image/` or `audio/`) and does not perform server-side file-signature validation in this route. Native media upload must remain disabled until content validation and upload error handling are hardened.
- Native group conversation loading and text sending are still not implemented. The safe next increment is read + text-only send using the protected group-message endpoints, followed by automated authorization/API-contract tests before media support.

Do not wire native group discovery to `/api/groups/all` or use the unauthenticated group read routes. A separately reviewed backend change should introduce a membership-scoped group-list contract and return only fields required by the client, while preserving the current web UI contract until compatibility is tested. This is a security/release gate, not a reason to bypass authorization in the native client.

## Native group-list increment

- Added authenticated `GET /api/groups/mine` for the native client. It selects groups where the verified user is a member or owner.
- The endpoint returns an allowlisted summary DTO only: group ID, display name, avatar, description, owner, privacy, computed member count, last-message preview, and timestamps. It does not return member usernames, admin usernames, or invite codes.
- The native API client calls this protected endpoint, and the native home screen now opens a group-list screen that displays only the user's groups.
- Added a unit test for the response allowlist and enabled that test in the native migration workflow.
- The native group list now opens a native group conversation screen. The native API client loads messages through the existing authenticated `GET /api/group-messages/:groupId` endpoint and sends text through the existing authenticated `POST /api/group-messages/send` endpoint.
- The first native group conversation increment is text-only. It does not expose photo/voice upload, reactions, edits, deletion, pinning, or read receipts. Those actions remain gated on dedicated authorization/API-contract tests and media validation.
- Native group history is currently bounded to the latest 50 messages; older-history paging UI is still outstanding and must be added before treating group-chat history parity as complete.
- The group-message routes apply authentication middleware, and the reviewed message handlers enforce group membership. This does not replace automated route-level tests or real-device verification.
