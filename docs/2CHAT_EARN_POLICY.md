# 2Chat Earn — Proposed Pilot Rules

## Scope
This is a proposed points schedule for the Earn preview. It is not a live cash programme. Points are non-transferable promotional units and have no cash, cryptocurrency, or withdrawal value while redemption is disabled.

## Proposed points schedule

| Activity | Points | Qualification |
| --- | ---: | --- |
| Daily check-in | 10 | One successful server-side claim per Nigeria calendar day |
| Complete profile | 30 | One-time award after first name and last name exist, a custom profile photo is uploaded, and bio contains at least 20 characters |
| Daily quiz | 10 | One server-validated attempt per Nigeria calendar day; correct answer only |
| Rewarded advertisement | 25 | Explicit opt-in and verified completed rewarded-ad callback |
| Qualified referral | 300 | New invitee, verified email, account at least 7 days old, genuine activity and anti-fraud review |
| Community Post | 50 | One published, non-removed Post per Nigeria calendar day; Shorts remain subject to approval |

## Limits
- Rewarded ads: maximum 5 verified completions per user per Nigeria calendar day (125 points/day).
- Check-in: maximum one credit per user per Nigeria calendar day.
- Referral: one inviter per invitee; no self-referrals; no reassignment after registration.
- Community task: one credit per task per user unless the task definition explicitly allows repeat completion.

## Referral verification dependency
The current registration handler creates accounts with `emailVerified: false` but does not start email OTP delivery during signup, even though separate verify/resend OTP endpoints exist. Therefore referral qualification must remain disabled until the registration-to-OTP flow is connected and tested end to end. Do not treat account age alone or a pending referral record as a qualified referral.

## Rewarded advertisements
The user must choose to watch the rewarded ad. Skipping or declining must not block normal app use. A reward is issued only after a trusted ad provider callback is cryptographically verified and its transaction ID is recorded idempotently. A client-side button or timer is never proof of completion.

The current 2Chat Android app is a WebView wrapper and does not yet include the Google Mobile Ads SDK, a production AdMob app ID/ad-unit ID, or a verified server-side verification (SSV) callback. Therefore the ad card remains disabled and no ad points are credited in this phase.

## Funding and redemption
No fixed Naira conversion is promised. Ad revenue varies by country, ad format, fill, and advertiser demand. Before cash redemption is enabled, 2Chat must:
1. Measure actual net ad revenue and refunds/invalid traffic.
2. Set aside a funded reward pool after platform costs, taxes, payment fees, and a fraud reserve.
3. Publish a conversion rate and minimum payout only after the pool can support it.
4. Keep a ledger separating promotional points from the existing Wallet cash/creator balances.

## Example earning pace (not a cash forecast)
At the proposed limits, a user completing all five rewarded ads in a day receives 125 points. A 10-point check-in would make 135 points for that day, before any qualifying referrals or tasks. This is points only, not a cash estimate.

## Compliance and user experience
Google-served rewarded ads must be opt-in, disclose the action and reward before each ad, allow the user to skip/dismiss without disrupting normal use, and deliver the promised reward. Use AdMob server-side verification to reduce spoofed completions. Review current AdMob rewarded-ad policies and Google Play policies before launch.

## Claim experience
During a claim attempt, the Earn page can display the 2Chat mark with a rotating animation and a clear verification message. The animation is presentation only: it does not prove an ad view, create a reward, or change a balance. The UI must enter the verified state only after the backend has accepted a cryptographically verified provider callback and returned the resulting reward status. A failed or cancelled claim hides the loader and must not credit points.


## Automatic pilot implementation
- Daily check-in: 10 points, enforced by a unique server-side idempotency key for each user and Nigeria calendar day (Africa/Lagos).
- Automatic Community Tasks: 50 points for one published, non-removed Post and one approved Short per Nigeria calendar day. A normal Post does not require an approval state; rejected or removed Posts are excluded. Shorts continue to require the existing approved moderation status. No per-user admin reward approval is required.
- Earn points are stored in a dedicated append-only EarnLedger and are not added to the existing Wallet coin or creator-cash fields.
- Invite attribution remains tracked. Referral rewards stay disabled until email verification/OTP and anti-fraud qualification are connected and tested.
- Rewarded Ads remain disabled pending AdMob SDK integration and cryptographic server-side verification.
- 2Chat Coin conversion is explicitly disabled. No points-to-coin rate is promised or credited. A future conversion must be funded, audited, versioned, and separately authorized; it must not silently alter the existing Wallet coin balance.

## Profile completion
- First name and last name are collected during registration and are immutable through the profile update API.
- Username remains editable subject to uniqueness and existing validation.
- The one-time 30-point profile award is credited only after the account has both registered names, a non-default avatar, and a bio of at least 20 characters.
- The award uses a unique ledger idempotency key and does not change Wallet balances.

## Daily quiz
- The server selects one question for each Nigeria calendar day from a server-owned question bank.
- The answer key is never returned to the client.
- Each account may submit one answer per Nigeria calendar day. Only a correct answer earns 10 points.
- Quiz attempts are stored separately with a unique user/day index; the EarnLedger remains the source of awarded points.
- A wrong answer uses that day's attempt. The next quiz becomes available on the next Nigeria calendar day.
