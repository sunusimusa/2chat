# 2Chat Native Android Migration

## Goal

Move the Android user interface from the current WebView shell to a fully native Kotlin + Jetpack Compose application without disrupting the currently published 2Chat release.

## Safety rules

- Keep `MainActivity` and its current launcher intent filter unchanged until native feature parity and release validation are complete.
- Build native screens alongside the existing app, behind a non-launcher activity during the foundation phase.
- Do not change backend contracts, authentication semantics, database schemas, or production data as part of UI migration.
- Reuse the existing Node.js/Express APIs, MongoDB persistence, Cloudinary media storage, and Firebase project where appropriate.
- Migrate one feature at a time and verify API, lifecycle, permission, accessibility, offline, and error states before switching entry points.
- Do not publish or merge this foundation into production until Android compilation and device testing pass.

## Target architecture

- UI: Kotlin + Jetpack Compose + Material 3.
- Navigation: Navigation Compose (to be introduced with the first real screen flow).
- State: ViewModels and lifecycle-aware state collection.
- Networking: typed API client with centralized authentication, timeout, retry, and error handling.
- Persistence: encrypted storage for credentials/tokens; Room only for explicitly approved offline data.
- Media: native Android camera/audio/video APIs and the existing Cloudinary upload flow.
- Push: retain Firebase Cloud Messaging and migrate notification routing to native destinations.

## Migration sequence

1. Foundation: Compose shell, theme, navigation conventions, build configuration, and API client boundary.
2. Authentication: login, registration, token lifecycle, secure session storage.
3. Core messaging: conversations, private/group messages, pagination, send/retry, replies, reactions, delete, and voice notes.
4. Social: home, profiles, friends, pages, notifications, and Shorts.
5. Calls and device integration: microphone, camera, contacts, call lifecycle, and push navigation.
6. Offline and resilience: connectivity state, cached read-only content where safe, retry queues for idempotent operations, and clear failure states.
7. Release migration: feature parity checklist, regression/security review, internal testing, closed testing, staged rollout.

## Current foundation scope

- Adds a non-launcher `NativeShellActivity` using Compose; the existing WebView `MainActivity` remains the launcher.
- Implements native login and registration against the existing authentication endpoints.
- Restores authenticated sessions by validating the stored token against the profile endpoint.
- Stores session tokens using Android Keystore-backed AES-GCM encryption on API 23+; API 21–22 currently require a deliberate secure-storage solution before native session persistence can be considered production-ready.
- Adds native chat-list and conversation screens with message pagination, text sending, delivery/read indicators, and emoji reactions.
- Keeps the current native messaging scope deliberately limited: image rendering/upload, voice notes, replies, deletion, and group-chat parity are not implemented in this screen yet.
- The native shell is still a development foundation, not a user-ready replacement for the published WebView app.

## Validation status and remaining work

- GitHub Actions compiles the Android debug Kotlin sources and resources. This is compile validation only; it does not prove runtime behavior or produce a release APK/AAB.
- Run automated unit and API-contract tests for authentication, session restoration, pagination, sending, and reactions.
- Install and launch the native shell on real Android devices, including API 21–22 and a modern Android version.
- Verify the existing WebView launcher remains unchanged.
- Review secure token persistence on API 21–22 before enabling native session restoration for those devices.
- Verify API base-URL configuration and production endpoint availability before release.
- Complete native messaging parity, accessibility, lifecycle, offline, and error-state checks before considering any launcher migration.
- Do not switch the launcher, merge this draft foundation, or publish a native release until the required validation is complete.
