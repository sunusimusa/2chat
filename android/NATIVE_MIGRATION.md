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

- Adds a non-launcher `NativeShellActivity` using Compose.
- Keeps the existing WebView `MainActivity` as the launcher.
- Adds Compose build dependencies only; no production screen or backend behavior is replaced yet.
- The shell is a development foundation, not a user-ready native app.

## Validation still required

- Run the Android Gradle debug compile and unit tests.
- Confirm Kotlin/Compose compiler compatibility with the repository's Android Gradle Plugin 9.0.0 setup.
- Install and launch the native shell on a real Android device.
- Verify the existing WebView launcher still behaves unchanged.
- Add automated tests before introducing authentication or message flows.
