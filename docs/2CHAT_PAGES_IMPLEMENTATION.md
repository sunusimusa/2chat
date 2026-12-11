# 2Chat Pages — implementation contract

Status: Foundation in progress  
Target branch: feature/2chat-pages-foundation

## Product rules

- A user may own at most five Pages.
- New Pages become active immediately; Page creation does not enter an admin approval queue.
- Page lifecycle and Page verification are separate:
  - pageStatus: active, suspended, deleted
  - verificationStatus: not_applied, pending, approved, rejected
- Deleting a Page releases one ownership slot. Suspended Pages continue to count toward the five-Page limit so suspension cannot be used to evade the limit.
- Page blocking is scoped to one Page. It must never mutate User.blockedUsers or suspend/block the user's 2Chat account.
- A blocked user may still view a public Page; they cannot follow, comment, react, message, or otherwise interact with that Page where those capabilities exist.
- Page owners cannot block themselves. Blocking is not a substitute for moderation of criticism or lawful disagreement.
- Reports are allegations, not proof. A report does not automatically suspend or delete a Page.
- Page creation is not Page verification. Verification requests use their own review workflow.
- Personal User verification and Page verification are independent. A verified owner never automatically verifies an owned Page.
- A Page owner may explicitly opt in to a separate “Managed by a verified 2Chat account” note. That note appears only while the owner’s personal badge is active; it is not the Page verification badge.
- The Page verified badge appears only after that Page’s own verification application is approved and while the Page remains active.

## Data model boundaries

- Page: Page identity, owner, public profile, lifecycle and verification state. Page verification evidence links and review notes are private moderation data, not public profile fields.
- PageBlock: Page-scoped user restriction and its reversible history.
- PageReport: user-submitted report about a Page and its moderation decision.
- Existing User.blockedUsers remains the personal-account block system.
- Existing Report remains the existing report pipeline until an explicit, tested integration is made. Page reports have a separate model so Page moderation cannot accidentally trigger existing user-account actions.

## Security requirements

- All ownership and moderation authorization must be enforced server-side.
- Never trust ownerId, reportedBy, blockedBy, role, status, or reviewer IDs supplied by the client.
- Validate ObjectIds and bounded text input.
- Apply authentication and rate limits to create/report/block endpoints.
- Use unique indexes to prevent duplicate active handles, follows and blocks.
- Treat suspended/deleted Pages as unavailable for normal public interactions.
- Record moderator decisions with actor, timestamp, action and reason.
- Page verification review must be separate from personal User verified-badge review. Only pending applications may be approved or rejected; review actions require an explanation and are audit logged.
- Verification approval must never activate a suspended Page or change its pageStatus.
- Do not expose reporter identity to Page owners.
- Avoid automatic punitive action solely because a Page was reported.
- Keep admin Page moderation behind existing server-side admin authorization.

## Google Play UGC readiness checklist

This feature is not Google Play approval certification. Before release, verify:
- Users accept Terms of Use and Community Standards before creating or uploading Page content.
- In-app reporting exists for Pages, users, posts, comments and other applicable UGC.
- In-app blocking exists for abusive users and clearly explains the scope of the block.
- Reports are reviewed and substantiated violations receive appropriate action.
- Users receive clear notices when enforcement affects them and have a usable appeal/contact route.
- Child-safety reports have a documented escalation and handling process.
- Privacy disclosures, data retention, account deletion and contact details match actual implementation.
- The Play Console content rating and Data safety declarations are accurate.
- Test the complete user journey on Android, not only the backend endpoints.

## Delivery sequence

1. Add isolated Page data models and automated model/policy tests.
2. Add authenticated Page creation, listing, lookup and ownership APIs.
3. Add Page follow and Page-scoped block/unblock APIs.
4. Add Page reports and admin moderation actions.
5. Build public Page UI and Page owner dashboard.
6. Integrate Page Management and Page Verification in Admin Center (Page Management and the Admin Page Verification review UI/API are implemented on the feature branch; the Page-owner application form is implemented; controller-flow integration tests cover owner submission through Admin review and owner status refresh).
7. Run regression, security, abuse-case and Android end-to-end tests.
8. Open a pull request; merge and deploy only after review and explicit approval.

## Explicit non-goals for the foundation

- No changes to existing User.blockedUsers.
- No changes to the existing Post model or feed until all Post consumers are mapped.
- No automatic Page suspension on report submission.
- No claim that the feature guarantees Google Play approval.
