# 2Chat Intent Protocol — Innovation Research & Working Paper

**Document ID:** 2CHAT-IP-RESEARCH-001  
**Version:** 0.1 — Research charter and initial hypothesis  
**Date:** 17 December 2026  
**Status:** Active research; concept not approved for implementation  
**Repository:** `sunusimusa/2chat`  
**Branch:** `research/intent-protocol-whitepaper-v0-1`

---

## 1. Executive summary

The purpose of this research is to identify and validate one genuinely differentiated, high-value capability for 2Chat. The target is not a collection of ordinary social features, a new coin, a token, or a cosmetic AI assistant. The target is a new user capability that can create meaningful real-world value, give people a reason to return, and potentially establish a distinct product category for 2Chat.

The current research candidate is **2Chat Intent Protocol**: a proposed way for people to express an intention in a structured, consent-controlled form and for 2Chat to help connect that intention to relevant people, knowledge, capabilities, resources, opportunities, and verifiable progress.

This is a **hypothesis**, not a claim of invention or novelty. Existing products already cover parts of the space: professional networking, job matching, goal tracking, AI agents, expert marketplaces, crowdsourcing, collaboration tools, and recommendation systems. The research must determine whether a new combination, interaction model, protocol, or outcome mechanism creates a materially different and defensible user experience.

No production code is authorized by this document. Research, competitive analysis, problem validation, technical design, and controlled prototypes must precede implementation.

## 2. The product question

Most social platforms primarily organize content, relationships, or professional identity. Users often have to move between separate services to turn a goal into action:

- search for information;
- discover relevant people;
- establish trust;
- find collaborators or resources;
- coordinate tasks;
- track progress;
- verify whether a useful outcome occurred.

The central research question is:

> Can 2Chat create a reliable, privacy-respecting system that understands what a person is trying to accomplish and helps coordinate the people, knowledge, capabilities, and opportunities needed to make measurable progress?

The product must solve a real problem better than the combination of existing tools. Merely putting existing features in one screen is not sufficient.

## 3. Historical design lesson: Bitcoin

Bitcoin is a useful example of problem-first protocol design, not a template that 2Chat should copy technically.

Satoshi Nakamoto's 31 October 2008 paper, *Bitcoin: A Peer-to-Peer Electronic Cash System*, focused on a specific problem: online payments required trusted intermediaries to prevent double-spending. The paper proposed a peer-to-peer mechanism using proof-of-work and a public transaction history. The first network block was created in January 2009, and the first software was released shortly afterward. Satoshi later handed ongoing development responsibilities to other contributors and withdrew from public participation.

Primary and authoritative historical references:
- Bitcoin whitepaper: https://bitcoin.org/bitcoin.pdf
- Original mailing-list announcement archive: https://satoshi.nakamotoinstitute.org/emails/cryptography/1/
- UK High Court judgment recording key historical milestones: https://www.judiciary.uk/wp-content/uploads/2024/05/COPA-v-Wright-Judgment.pdf

Lessons to apply:
1. Start with a sharply defined unsolved problem.
2. Explain the proposed mechanism, not just the desired outcome.
3. State assumptions, limitations, and failure modes.
4. Build a small working demonstration only after the mechanism is clear.
5. Make the design reviewable by independent people.
6. Do not confuse a compelling narrative with technical proof.
7. Build a system that can continue to evolve through contributions from others.

What not to copy:
- 2Chat does not need a cryptocurrency, token, mining, blockchain, proof-of-work, or artificial decentralization.
- An anonymous founder story is not a product strategy.
- Bitcoin's success does not imply that a social protocol will achieve similar adoption.

## 4. Candidate concept: 2Chat Intent Protocol

### 4.1 Working definition

An **Intent** is a structured, user-controlled expression of:
- an outcome the person wants to reach;
- their current context or stage;
- what they already have or can contribute;
- what they need;
- constraints and preferences they choose to disclose;
- the kinds of help, collaboration, or opportunities they are open to;
- evidence that may later demonstrate progress or completion.

The protocol would define how intents are represented, discovered, matched, acted upon, updated, expired, and measured, while respecting privacy and user consent.

### 4.2 Intended user experience

Example: a person wants to become a software developer.

A basic social platform may recommend programming videos or groups. A basic AI assistant may generate a learning plan. A job platform may show vacancies.

The proposed 2Chat experience would investigate whether one coherent flow can:
1. understand the intended outcome and the person's current stage;
2. identify missing capabilities, knowledge, practice, feedback, and opportunities;
3. find relevant public learning resources and consenting people;
4. explain why each match is relevant;
5. allow the user to choose whether to connect or collaborate;
6. coordinate agreed next steps;
7. record progress without exposing private information;
8. let the user decide what evidence, if any, becomes shareable.

This example is illustrative. The product must not promise employment, income, customers, qualifications, or guaranteed success.

### 4.3 Possible differentiating mechanism

The research should test a combination of four mechanisms:

**A. Intent representation**  
A structured, multilingual representation of what someone wants to accomplish, rather than relying only on profile keywords or a single search phrase.

**B. Capability and need relationships**  
A graph of user-consented capabilities, needs, resources, and opportunities. A person may contribute one small part of a larger goal; the system should not assume one perfect helper exists.

**C. Explainable coordination**  
The system explains why it proposes a person, resource, or next step. Users approve connections and actions. The system should not silently message people or enroll them in projects.

**D. Outcome evidence**  
Progress is based on user-controlled milestones and, where appropriate, confirmation from participants. Avoid public scores that reward popularity, fabricated outcomes, or sensitive disclosures.

These are research hypotheses. Each mechanism must be compared with existing systems independently and as a combined experience.

## 5. Existing 2Chat foundation — preserve, do not rebuild

The repository's existing Intent Network foundation already includes:
- private-by-default Goals and milestones;
- explicit, user-created Intent Cards;
- needs and offers;
- deterministic, explainable lexical matching;
- connection requests controlled by the recipient;
- blocking and visibility rules;
- expert discovery and verification workflows;
- booking flows;
- language support including English, Hausa, French, Spanish, and Arabic.

The current matcher is rule-based/lexical, not semantic AI. The existing Goals feature and Intent Network must not be rewritten as part of this research.

Current product and engineering baseline:
- `docs/INTENT_NETWORK_FOUNDATION.md`

The proposed protocol must build on this foundation only if research demonstrates a clear incremental benefit. It must not duplicate existing cards, goals, connections, expert discovery, or bookings under new names.

## 6. Initial competitor and adjacent-category map

The research must compare products by actual workflows, not just marketing descriptions.

| Category | Examples to investigate | Existing value to compare |
|---|---|---|
| Professional identity and networking | LinkedIn | Identity, professional graph, jobs, connections |
| Communities and group coordination | Facebook Groups, Discord | Communities, discussion, member coordination |
| Learning and knowledge | YouTube, Coursera | Learning content, structured courses |
| Goal and accountability apps | GRIT, Meau, Goalbadger, Manifest | Goals, accountability, progress |
| Help and volunteer matching | 2Help and comparable services | Matching needs with offers of help |
| Crowdsourcing and open innovation | HeroX, Kaggle, MIT CoLabs | Distributed contributions to problems |
| AI agents and assistants | Current leading AI assistants and agent platforms | Planning, tool use, delegated tasks |
| Expert and service marketplaces | Relevant local and global marketplaces | Paid expertise, discovery, trust and reviews |

This list is an initial discovery map, not an exhaustive market survey and not a verified claim that all named products remain active or offer every listed capability. Each product needs a dated review of its current product, geography, pricing, onboarding, workflow, limitations, and user feedback.

Important rule: if a competitor already delivers the proposed core workflow, record it and revise or reject the hypothesis. Do not manufacture differentiation by changing the feature name.

## 7. Novelty test — what would count as meaningfully new?

A feature is not novel merely because:
- it uses AI;
- it has a new name;
- it combines a feed with a chatbot;
- it has a graph database;
- it uses blockchain;
- it displays a new dashboard;
- it puts several existing services into one application.

Potentially meaningful differentiation would require evidence of at least one of the following:
1. A distinct intent data model that enables matching or coordination unavailable in comparable products.
2. A materially better way to assemble partial contributions from multiple people toward one user-defined outcome.
3. A consent-based cross-context workflow that connects discovery, collaboration, and outcome evidence with less friction and better trust.
4. A multilingual intent understanding and matching capability that performs measurably better for underserved languages and mixed-language users.
5. A network effect where more high-quality, consented capabilities and needs improve match quality and outcomes, not merely content volume.

These are candidate novelty dimensions, not claims that they are unprecedented. Patentability and freedom-to-operate require separate professional searches and legal review.

## 8. Research questions and workstreams

### Workstream 1 — Problem discovery
- What high-frequency, high-friction problem do users face when trying to move from intention to action?
- Which groups experience the problem most strongly?
- What do they currently do, and where does the process fail?
- What measurable cost does the failure create: time, money, missed opportunity, confusion, or loss of trust?

Deliverable: problem statement, user segments, evidence log, and problem severity assessment.

### Workstream 2 — Competitive research
For each competitor:
- inspect the current product and official documentation;
- test the actual user journey where possible;
- record strengths, limitations, target users, pricing, and geography;
- inspect recent reviews and credible user discussions;
- identify patents, papers, standards, and open-source implementations relevant to the proposed mechanism.

Deliverable: competitor matrix and feature-overlap map with dated sources.

### Workstream 3 — Technical novelty
- Search academic literature for intent representation, human-computation systems, collective intelligence, recommender systems, multi-agent coordination, capability graphs, and outcome verification.
- Search patents and patent applications for similar workflows and data structures.
- Separate known prior art, plausible combinations, and untested hypotheses.
- Do not claim novelty or patentability from ordinary web searches alone.

Deliverable: prior-art map and novelty-risk assessment.

### Workstream 4 — User validation
Interview people across at least three contexts:
- people seeking to learn or develop a skill;
- people trying to solve a practical or business problem;
- people who can contribute expertise, resources, or time.

Ask about real recent behavior, not whether they like the idea. Seek examples of what they tried, what failed, what it cost, and what they would trust a platform to do.

Deliverable: interview notes, repeated pain points, disconfirming evidence, and a clear go/no-go recommendation.

### Workstream 5 — Technical feasibility
Evaluate a minimal architecture compatible with the existing 2Chat stack:
- Node.js / Express API;
- MongoDB / Mongoose;
- authenticated user identity and existing privacy/block controls;
- deterministic matching as a baseline;
- optional semantic retrieval behind a server-side provider interface only if tests show improvement;
- auditable state transitions;
- rate limits, abuse controls, deletion and expiry;
- no client-side secrets and no unnecessary sensitive data.

Deliverable: architecture decision record, data model proposal, API boundaries, threat model, and cost estimate.

### Workstream 6 — Prototype and experiment
Only after the previous workstreams:
- choose one narrow use case;
- test it with a small, invited cohort;
- compare against the current Intent Network workflow;
- measure task completion and outcome quality;
- stop if the new workflow does not outperform the simpler baseline.

Deliverable: prototype, experiment report, and decision to iterate, pivot, or stop.

## 9. Proposed architecture — conceptual only

Potential components, subject to research:

1. **Intent Registry** — stores the user's explicit, structured intent and lifecycle state.
2. **Consent and Visibility Policy** — controls what may be used for matching and what may be shown to whom.
3. **Capability Graph** — represents user-consented skills, offers, needs, resources, and relationships.
4. **Matching and Explanation Engine** — proposes relevant people/resources and explains the reasons.
5. **Coordination Layer** — supports user-approved requests, collaboration steps, and milestones.
6. **Outcome Evidence Layer** — stores minimal evidence and confirmations selected by users.
7. **Evaluation Layer** — measures relevance, usefulness, fairness, abuse, and outcomes.

Do not commit to a graph database prematurely. MongoDB may be sufficient for an initial prototype; a graph database should be considered only if measured query and relationship complexity justify it.

## 10. Privacy, safety, and trust requirements

- Private by default; explicit opt-in for each public or shareable intent.
- Never infer permission to publish a private Goal.
- Never expose private messages, private goals, precise location, or sensitive personal information for matching without explicit consent and a clear lawful basis.
- Users must be able to inspect, edit, pause, expire, and delete their intents.
- Explain recommendations and provide controls to dismiss or correct them.
- Do not automatically contact, invite, hire, pay, or enroll another person.
- Protect against spam, scams, impersonation, fake expertise, harassment, and coordinated manipulation.
- Do not create public reputation scores without robust validation and appeal mechanisms.
- Make clear that a match is not proof of competence, trustworthiness, employment eligibility, or guaranteed outcome.
- Minimize data retention and document deletion behavior.
- Conduct a privacy and security review before any live pilot.

## 11. Success measures — no vanity metrics

Primary measures:
- **Intent activation:** percentage of users who create a clear, valid intent.
- **Qualified match rate:** percentage of intents receiving at least one match that users judge relevant.
- **Time to useful next step:** time from intent creation to a user-approved, useful action.
- **Collaboration start rate:** percentage of accepted matches that begin a meaningful activity.
- **Outcome completion rate:** percentage of eligible intents that reach a user-defined milestone or outcome.
- **Repeat useful use:** percentage of users who return because they have another meaningful action or contribution, not because of forced streaks or notifications.
- **Trust and safety:** reports, blocks, spam, harmful matches, privacy incidents, and dispute rates.
- **Incremental lift:** improvement over the existing Intent Network baseline.

Retention must be measured in a controlled pilot. Do not claim that the feature will make users open 2Chat daily before evidence exists.

## 12. Key risks and reasons to reject the idea

| Risk | Why it matters | Mitigation or rejection condition |
|---|---|---|
| Existing products already solve the core job | No defensible differentiation | Narrow, redesign, or stop |
| Cold-start problem | Few users/capabilities create poor matches | Start with one dense use case and invited cohort |
| Low-quality or fake offers | Users lose trust | Consent, reporting, evidence and moderation |
| AI hallucinated matches | Wasted time or harm | Explanations, user confirmation, deterministic fallback |
| Privacy leakage | Sensitive goals may be exposed | Data minimization and strict access controls |
| Coordination overhead | The system creates more work than it removes | Measure time-to-useful-action |
| Weak repeat use | Users complete one task and leave | Validate recurring use cases; do not add artificial engagement loops |
| High AI cost | Unsustainable unit economics | Start with deterministic baseline; measure before adding AI |

The research must be willing to reject the candidate. The objective is a valuable product, not defending a preferred name.

## 13. Initial go/no-go gates

Do not start production implementation until all of the following are met:

- [ ] A specific, repeated user problem is supported by evidence.
- [ ] The competitor review shows a meaningful workflow gap.
- [ ] Academic and patent searches have been documented.
- [ ] The proposed mechanism is distinct from existing 2Chat Goals and Intent Network behavior.
- [ ] Users can understand the value without a long explanation.
- [ ] A small prototype can test the riskiest assumption.
- [ ] Privacy, security, abuse, and operating costs have a credible design.
- [ ] The experiment has measurable success and stop criteria.

## 14. Current decision

**Decision: Continue research; do not implement yet.**

2Chat Intent Protocol remains a candidate, not an approved product feature. The next step is to complete a source-backed competitor and prior-art investigation, then conduct problem interviews. If the evidence shows that the core value is already well served, the candidate must be changed or abandoned.

The existing Intent Network remains intact and should continue through its separate manual QA and release-readiness work. This innovation research must not destabilize the current app or delay essential release work.

## 15. Handoff instructions for a future ChatGPT conversation

When this document is opened in a new conversation:

1. Read this entire file before proposing implementation.
2. Inspect the current `main` branch and `docs/INTENT_NETWORK_FOUNDATION.md` for changes since this document was written.
3. Continue with **Workstream 2: Competitive Research**, then **Workstream 3: Technical Novelty / Prior Art**.
4. Use dated, primary sources wherever possible. Distinguish verified facts, vendor claims, user reports, and hypotheses.
5. Update this document with evidence, source links, findings, and decision changes. Do not silently overwrite unresolved questions.
6. Do not write production code, alter `main`, merge a PR, or build an AAB without explicit authorization.
7. Preserve all existing 2Chat features and avoid rewriting the current Goals or Intent Network foundation.
8. If the user says “continue the 2Chat innovation research,” resume from this document and report the next concrete research task.

---

## References consulted for this initial version

1. Satoshi Nakamoto, *Bitcoin: A Peer-to-Peer Electronic Cash System* (31 October 2008): https://bitcoin.org/bitcoin.pdf
2. Satoshi Nakamoto, original cryptography mailing-list announcement (31 October 2008): https://satoshi.nakamotoinstitute.org/emails/cryptography/1/
3. UK High Court, *COPA v Wright* [2024] EWHC 1198 (Ch), historical findings concerning Bitcoin's publication, launch, and early development: https://www.judiciary.uk/wp-content/uploads/2024/05/COPA-v-Wright-Judgment.pdf
4. Existing 2Chat Intent Network product and engineering baseline: https://github.com/sunusimusa/2chat/blob/main/docs/INTENT_NETWORK_FOUNDATION.md

**Source discipline:** This first version records a research direction and a small set of historical references. It does not claim an exhaustive competitor review, patent search, scientific literature review, user validation, or proof of novelty. Those are explicit next steps.
