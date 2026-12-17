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


---

# Research Addendum 01 — Competitive Landscape & Product Overlap

**Date:** 17 December 2026  
**Workstream:** 2 — Competitive Research  
**Status:** Preliminary desk research; not exhaustive

## A. Executive finding

The initial competitive scan materially narrows the original hypothesis.

The broad idea — express a need or goal, use AI or matching to find people/resources, coordinate work, and track an outcome — is **not novel by itself**. Products and research already cover substantial parts of this workflow:

- 2Help directly supports people asking for help, offering help, discovering nearby people, matching, chat, translation, and safety mechanisms.
- HeroX supports open problem challenges, recruiting global solvers, team formation, submissions, judging, and rewards.
- Kaggle supports community competitions, problem statements, participant teams, datasets, submissions, scoring, discussion, and leaderboards.
- MIT's Center for Collective Intelligence has researched and operated online CoLabs for collective problem-solving since 2009, including large public participation.
- Google Gemini Agent (announced in October 2026 and expanded in December 2026) is positioned around giving an agent objectives and allowing it to plan and execute multi-step work across connected tools, with governance and human approval.
- Academic research has already studied intent-aware recommendation, user intent modeling, collective intelligence, human-AI collaboration, and multi-agent systems.

Therefore, the current broad 2Chat Intent Protocol thesis is too broad to claim as an invention. The research must identify a narrower, measurable gap that existing platforms do not adequately solve, and determine whether 2Chat can solve it better.

## B. Competitor and adjacent-system review

### 1. 2Help — direct overlap with ask/offer/person matching

Official sources:
- Product overview: https://2help.app/en-us/
- Getting started: https://2help.app/getting-started/
- Launch announcement (27 November 2026): https://2help.app/en-us/news/2help-is-live/
- Help center: https://2help.app/en-us/faq/

Observed capabilities from official product material:
- Users can ask for help and offer their own time, skills, or experience from one profile.
- Users can search in natural language, browse people in card/list/map views, and discover nearby offers/needs.
- Matching or accepted message requests open a chat to agree on details.
- The product describes translation, profile/identity checks where available, suspicious-activity signals, reporting, blocking, warnings, and AI-assisted fraud detection.
- Help may be voluntary or paid; the platform states it does not ordinarily perform, direct, insure, or guarantee the help.

Implication for 2Chat:
- A generic "What I Need / What I Can Offer" matching feature is already directly represented in a current product.
- 2Chat's existing Intent Cards and connection requests overlap with this category.
- Do not position nearby help matching, natural-language need descriptions, translation, or basic safety checks as unique differentiators.
- Potential gap to investigate: multi-stage, long-horizon outcomes requiring several independent contributions, rather than one local person-to-person help connection. This is a hypothesis, not yet validated.

### 2. HeroX — crowdsourced problem-solving and challenge management

Official sources:
- About: https://www.herox.com/about
- How it works: https://www.herox.com/how-it-works
- FAQ: https://www.herox.com/faq

Observed capabilities:
- Organizations or individuals define an outcome-based challenge and success criteria.
- A global community of innovators can discover and contribute solutions.
- Participants can form teams, work independently, submit entries, and compete.
- Challenge owners can set timelines, rewards, judging and intellectual-property terms.
- The platform supports challenge design, promotion, submissions, evaluation and winner selection.

Implication for 2Chat:
- "Post a problem and let people worldwide solve it" is not novel.
- Crowdsourcing, team formation, challenge submissions, judging, and prize-based innovation are established product patterns.
- A possible gap to investigate is continuous, non-contest collaboration for ordinary people and small teams, where partial contributions are assembled over time and no single winner is required. This remains unvalidated.

### 3. Kaggle — problem competitions and measurable evaluation

Official sources:
- Competitions: https://www.kaggle.com/competitions/
- Community competitions: https://www.kaggle.com/community/

Observed capabilities:
- People and organizations publish a defined problem and dataset.
- Participants or teams build and submit solutions.
- Evaluation metrics, automated scoring, leaderboards, notebooks and discussion are supported.
- Community competitions allow a range of groups to host their own challenges.

Implication for 2Chat:
- Problem statements, public participation, team collaboration, measurable submissions and outcome leaderboards are established.
- 2Chat should not recreate a competition platform unless a distinct user need and mechanism are proven.
- A possible gap is coordinating heterogeneous non-code contributions (for example research, local knowledge, translation, design, access, testing, distribution) into one shared outcome. This needs real user validation.

### 4. MIT Center for Collective Intelligence — research prior art

Official sources:
- About: https://cci.mit.edu/about/
- Online group problem solving with CoLabs: https://cci.mit.edu/online-group-problem-solving-with-colabs/
- Collective Intelligence Design Lab: https://cci.mit.edu/research/cidesignlab/
- Designing collectively intelligent systems: https://cci.mit.edu/designing-collectively-intelligent-systems/

Observed research:
- MIT describes collective intelligence as connecting people and computers so that, together, they can act more intelligently than individuals, groups or computers alone.
- CCI reports that it has fielded online CoLab platforms since 2009 to address complex challenges.
- Examples include Climate CoLab, which gathered ideas from a global community of more than 125,000 participants, and other public problem-solving platforms.
- The Collective Intelligence Design Lab explicitly works on designing systems that organize people and technology to solve important problems, not merely collecting answers.

Implication for 2Chat:
- The broad concept of combining human intelligence and computers to solve complex problems has deep academic and practical prior art.
- "Collective Intelligence" cannot be the claimed novelty.
- A 2Chat product must specify a distinctive mechanism, user population, coordination structure, data model, or validated outcome advantage.

### 5. Google Gemini Agent — objective-driven multi-step AI execution

Official sources:
- Google Cloud announcement (8 October 2026): https://cloud.google.com/blog/products/ai-machine-learning/welcome-to-gemini-at-work-2026
- Google Cloud expansion (9 December 2026): https://cloud.google.com/blog/products/ai-machine-learning/whats-new-gemini-agent
- Google Workspace agent announcement (9 December 2026): https://workspace.google.com/blog/product-announcements/introducing-the-gemini-agent-and-minis-in-google-workspace

Observed capabilities described by Google:
- Users can provide objectives rather than detailed step-by-step instructions.
- The agent plans and performs multi-step work across connected tools and organizational context.
- Work can persist in the cloud and continue across devices.
- Specialized agents can coordinate parts of a workflow.
- Enterprise governance, permissions and human approval are part of the product framing.

Implication for 2Chat:
- "Tell AI what outcome you want and let it plan the steps" is no longer a credible differentiator by itself.
- 2Chat should not compete head-on with a general-purpose cross-app agent on tool execution.
- A potential distinction to investigate is a **human capability network**: discovering, consenting, assembling and coordinating real people whose partial capabilities are needed for an outcome. AI could assist coordination, but the human network would be the core value.
- Even this distinction must be checked against marketplaces, crowdsourcing systems, team platforms and research.

### 6. LinkedIn — professional network evolution

Official source:
- LinkedIn product announcement (2026): https://news.linkedin.com/2026/new-ways-to-build-meaningful-connections

Observed capabilities:
- Network feed for updates from connections and followed people.
- Digital business cards and private profile notes intended to preserve context around professional relationships.

Implication for 2Chat:
- A professional network feed, profile context, and easier connection maintenance are not unique.
- 2Chat must distinguish itself by the work users can accomplish through the network, not by another feed or contact surface.

## C. Academic and research prior art

### Intent-aware recommendation
- Jannach and Zanker, *A Survey on Intent-aware Recommender Systems* (2024): https://arxiv.org/abs/2406.16350
- The survey describes approaches that account for a user's changing reason for accessing a service, including intent prediction, latent intent modeling and diversification.

Implication:
- Modeling user intent for recommendations is an established research field.
- The existence of an "Intent Graph" or intent-aware recommender alone is not enough to establish novelty.

### Conversational user-intent modeling
- *Understanding user intent modeling for conversational recommender systems: a systematic literature review* (2024): https://link.springer.com/article/10.1007/s11257-024-09398-x
- The review analyzes multiple intent-modeling approaches and commonly used features in conversational recommendation.

Implication:
- Inferring goals and motivations from natural language is established research.
- A product claim must be tied to a specific measurable advantage, not merely natural-language understanding.

### Human-AI collective intelligence
- *How large language models can reshape collective intelligence*, Nature Human Behaviour (20 September 2024): https://www.nature.com/articles/s41562-024-01959-9
- The paper reviews how LLMs may change the aggregation and coordination of human knowledge and discusses opportunities, risks and open questions.

- *AI-enhanced collective intelligence* (2024): https://pmc.ncbi.nlm.nih.gov/articles/PMC11573907/
- This work considers AI as an assistive or participatory member of human collectives.

Implication:
- Human-AI collaboration for collective problem solving is already a substantial research direction.
- 2Chat must define what its system does differently and how to evaluate it.

## D. Comparative matrix

| Capability | 2Help | HeroX | Kaggle | MIT CoLabs / CCI | Gemini Agent | Existing 2Chat |
|---|---|---|---|---|---|---|
| Express a need or goal | Yes | Challenge/problem | Competition problem | Challenge/problem | Objective | Goals and Intent Cards |
| Find people/contributors | Nearby matching | Global solver community | Participants/teams | Public/community participants | Agents and connected coworkers | Deterministic people matching |
| Multi-person collaboration | Chat/arrangements | Teams | Teams/discussions | Collective problem solving | Human-agent/team workflows | Connections and existing chat |
| Multi-step coordination | Limited public product description | Challenge lifecycle | Competition lifecycle | Research-specific system design | Yes, agent workflows | Not a general outcome orchestrator |
| Measurable outcomes | User-arranged help | Submissions/judging/rewards | Metrics/leaderboards | Challenge-specific outcomes | Completed agent tasks | Goals/milestones and booking states |
| Local everyday help | Core use case | Not core | Not core | Not core | Not core | Not core |
| Open global challenge solving | Not core | Core | Core within competition formats | Core in selected CoLabs | Agent execution rather than open human crowd | Not yet |
| Cross-domain partial contribution assembly | Not established by reviewed public material | Team/solver contributions | Team contributions in technical competitions | Possible in designed CoLabs | Agent/sub-agent task division | Not yet demonstrated |

"Not established by reviewed public material" means the reviewed sources did not clearly document the capability; it is not proof that the product cannot do it.

## E. Revised research conclusion

The original 2Chat Intent Protocol candidate is too broad. The following are already established and must not be marketed as new inventions:
- ask/offer matching;
- intent-aware recommendations;
- AI-generated goal plans;
- objective-driven AI agents;
- crowdsourced problem challenges;
- online collective intelligence;
- team formation and collaboration;
- progress tracking and outcome dashboards.

The research should now narrow to this question:

> Can 2Chat enable ordinary people to assemble and coordinate multiple independent, partial human contributions — skills, local access, knowledge, testing, translation, distribution, equipment or time — into one user-defined outcome, without requiring a formal contest, employer, expert marketplace, or pre-existing team?

This is provisionally called **multi-contributor outcome orchestration**. The phrase is a research label, not a product name or novelty claim.

A potentially distinctive 2Chat mechanism would need to demonstrate all of the following:
1. One outcome can be decomposed into independently understandable contribution needs.
2. Different people can offer only the part they can genuinely contribute.
3. The system can identify dependencies and sequence contributions, not merely rank people.
4. The outcome owner retains control over acceptance, scope, permissions and final decisions.
5. Contributions can be assembled from weak ties and people who do not already know one another.
6. Evidence of progress is captured without turning the system into a popularity leaderboard.
7. The workflow produces better outcomes or lower coordination cost than existing groups, marketplaces, crowdsourcing platforms or general AI agents.

This is still close to established crowdsourcing and collective intelligence. The next research must look for a narrower unmet need, especially in small, real-world, cross-domain tasks and underserved multilingual communities.

## F. Revised go/no-go status

**Current status: Continue research; no implementation approval.**

The competitor scan has disproved the broad novelty framing. It has not disproved the possibility of a narrower product opportunity.

Before prototype work, complete:
- user interviews focused on real examples of multi-person coordination failure;
- detailed workflow tests of 2Help, HeroX and relevant collaboration tools;
- patent and scholarly prior-art searches for contribution decomposition, capability matching, task dependency orchestration, and outcome verification;
- a comparison against a simple group-chat + task-board baseline;
- a clear first user segment and one recurring problem.

A prototype should be rejected if it merely recreates a project board, crowdsourcing contest, help marketplace, group chat, or AI task planner.

## G. Sources added in this research pass

1. 2Help official product overview: https://2help.app/en-us/
2. 2Help official launch announcement, 27 November 2026: https://2help.app/en-us/news/2help-is-live/
3. 2Help getting started: https://2help.app/getting-started/
4. HeroX official overview: https://www.herox.com/about
5. HeroX how it works: https://www.herox.com/how-it-works
6. Kaggle community competitions: https://www.kaggle.com/community/
7. Kaggle competitions: https://www.kaggle.com/competitions/
8. MIT CCI online CoLabs: https://cci.mit.edu/online-group-problem-solving-with-colabs/
9. MIT CCI Collective Intelligence Design Lab: https://cci.mit.edu/research/cidesignlab/
10. Google Cloud Gemini Agent, 8 October 2026: https://cloud.google.com/blog/products/ai-machine-learning/welcome-to-gemini-at-work-2026
11. Google Cloud Gemini Agent expansion, 9 December 2026: https://cloud.google.com/blog/products/ai-machine-learning/whats-new-gemini-agent
12. LinkedIn 2026 networking features: https://news.linkedin.com/2026/new-ways-to-build-meaningful-connections
13. Jannach & Zanker, intent-aware recommender systems (2024): https://arxiv.org/abs/2406.16350
14. Nature Human Behaviour, LLMs and collective intelligence (2024): https://www.nature.com/articles/s41562-024-01959-9
15. Systematic review of conversational recommender intent modeling (2024): https://link.springer.com/article/10.1007/s11257-024-09398-x
16. AI-enhanced collective intelligence (2024): https://pmc.ncbi.nlm.nih.gov/articles/PMC11573907/

**Limitations:** This is a desk-research scan based on public product and research pages. It is not a hands-on product teardown, complete global competitor census, legal patentability opinion, freedom-to-operate analysis, or user study. Competitor features and availability can change. All product claims should be rechecked before external publication.


---

# Research Addendum 02 — Preliminary Patent / Prior-Art Scan

**Date:** 17 December 2026  
**Workstream:** 3 — Technical Novelty / Prior Art  
**Status:** Preliminary keyword-based patent discovery; not a legal opinion

## A. Critical finding

The first patent scan found prior art that directly overlaps several mechanisms previously proposed for 2Chat:

- combining human and machine contributions to solve tasks;
- routing work to people based on skills, interests, and past performance;
- decomposing complex work into subtasks and allocating them to multiple contributors;
- matching task requirements with worker metadata;
- assigning human-solvable and machine-solvable work separately and combining the results;
- identifying collaborators, assigning tasks, verifying task completion, and scoring project feedback.

This materially weakens any claim that the broad mechanism of "AI breaks a goal into tasks, matches people by capability, coordinates them, and combines their work" is new.

A patent publication is not automatically a valid, enforceable, granted, unexpired, or applicable patent in every country. The search results are discovery leads only. Legal status, priority dates, claims, family members, jurisdictions, prosecution history, and claim construction require professional review.

## B. Patent documents requiring detailed claim review

### 1. US20120005131A1 — Combining Human and Machine Intelligence to Solve Tasks With Crowd Sourcing
Google Patents: https://patents.google.com/patent/US20120005131A1/en

The abstract and claims describe:
- combining human contributions and computer-based guidance;
- building predictive models from information about people's and machines' abilities;
- routing tasks to people based on prior performance and interests;
- optimally distributing tasks among participants;
- combining human and machine contributions into a global solution.

**Overlap:** High with the proposed human-capability matching and human-AI contribution aggregation concept.

**Research implication:** Do not claim that matching people and machines by capability and combining their contributions is itself new.

### 2. US20140214467A1 — Task Crowdsourcing Within an Enterprise
Google Patents: https://patents.google.com/patent/US20140214467A1/en

The abstract describes receiving task features and user features, comparing them, and recommending tasks to particular users.

**Overlap:** Task-to-person matching based on user and task metadata.

**Research implication:** Basic task/skill matching is established prior art.

### 3. EP2905729A1 — System and Method for Providing Crowd Sourcing Platform for Task Allocation
Google Patents: https://patents.google.com/patent/EP2905729A1/en

The claims describe:
- a user-configured protocol for task actions;
- a hierarchy of micro-tasks;
- assignment of actions to micro-tasks;
- allocation of micro-tasks to users based on metadata, time, task size and interface context.

**Overlap:** Configurable task decomposition and distribution to multiple users.

**Research implication:** A task hierarchy and micro-task allocation are not, by themselves, a defensible novelty claim.

### 4. US20140156325A1 — Selective Automated Transformation of Tasks in Crowdsourcing Systems
Google Patents: https://patents.google.com/patent/US20140156325A1/en

The publication describes determining whether complex tasks should be decomposed into atomic tasks or combined into bundled tasks before distribution through a crowdsourcing marketplace.

**Overlap:** Automated task decomposition and bundling.

**Research implication:** Merely using AI to split or combine tasks does not establish novelty.

### 5. US20200293995A1 — Crowdsourcing Multi Disciplinary Creative Work Through a Network
Google Patents: https://patents.google.com/patent/US20200293995A1/en

The abstract describes:
- identifying a creative request;
- finding resources and collaborators;
- mapping multiple tasks;
- assigning tasks based on collaborator fit;
- verifying task completion;
- creating project feedback loops and project scores.

**Overlap:** Particularly close to the earlier idea of multi-contributor project coordination, collaborator matching, completion verification and feedback.

**Research implication:** The broad "multi-contributor outcome orchestration" concept is not sufficiently distinct on its current description.

### 6. US20180240062A1 — Collaborative Algorithm Development, Deployment, and Tuning Platform
Google Patents: https://patents.google.com/patent/US20180240062A1/en

The claims describe dividing work into human-solvable and computer-solvable tasks, allocating them to crowdsourcing and AI systems, combining solutions, and potentially compensating contributors based on contributions.

**Overlap:** Human/AI task division, contribution aggregation and contribution-based compensation.

**Research implication:** A proposed human-plus-AI collaboration and reward system must be differentiated beyond task splitting and contribution accounting.

### 7. US20150178134A1 — Hybrid Crowdsourcing Platform
Google Patents: https://patents.google.com/patent/US20150178134A1/en

Describes allocating units of work to either a computer-based resource or a crowdsourcing resource based on suitability and completion metrics.

**Overlap:** Hybrid human-computer work allocation.

### 8. US201603...? / other task recommendation families

Additional search leads include:
- US10445671B2 — crowdsourcing a task: https://patents.google.com/patent/US10445671B2/en
- US20160232474A1 — recommending crowdsourcing tasks: https://patents.google.com/patent/US20160232474A1/en
- US8794971B2 — assigning a task to a crowdsourcing platform: https://patents.google.com/patent/US8794971B2/en
- US8789053 — task execution and delegation by autonomous mobile agents based on an intent knowledge base: https://patents.justia.com/patent/8789053
- US20210278941A1 — collaboration user interface for computing device: https://patents.google.com/patent/US20210278941A1/en
- CN119151267A — crowdsourced task distribution for complex multi-person collaboration: https://patents.google.com/patent/CN119151267A/en

These are leads for claim-by-claim review, not conclusions about legal scope or enforceability.

## C. What this means for the 2Chat concept

The following proposed elements have significant prior-art exposure and must not be described as new inventions without a much narrower and supported claim:

| Proposed element | Prior-art exposure |
|---|---|
| User states a goal/problem | High |
| AI decomposes it into subtasks | High |
| Match people to tasks using skills/metadata | High |
| Route tasks to a crowd | High |
| Combine human and AI contributions | High |
| Assign partial contributions to multiple people | High |
| Verify task completion | High |
| Track project outcomes and feedback | High |
| Reward people based on contribution | High |

The broad protocol candidate should therefore be treated as **not novel on the evidence currently reviewed**.

This is not a final legal conclusion. It is a product-research warning: we have not found a sufficiently distinctive mechanism yet.

## D. Revised research direction — search for the unsolved coordination problem

Do not continue polishing the current broad architecture. Instead, investigate whether a much narrower human-network problem remains poorly solved.

Candidate research questions:

1. **Cross-context capability discovery:** Can a person find a useful capability in someone outside their existing professional, geographic, or language network, without needing that person to register for a formal challenge or marketplace?
2. **Contribution portability:** Can a contributor express a small, reusable offer of capability that can be safely discovered and accepted across multiple user-defined outcomes, without exposing a full CV, private profile, or sensitive data?
3. **Consentful introduction:** Can the system make a high-value introduction between two people, explain the mutual value, and let each independently approve what context is shared?
4. **Unmet-demand signal:** Can the system identify repeated, consented demand for a missing skill, service, resource or knowledge in a community, then help people decide whether to supply it — without exposing individual private needs?
5. **Multilingual semantic bridge:** Can a user express a need in Hausa while another person offers a relevant capability in French or Arabic, and can the system preserve nuance, constraints and trust rather than merely translate keywords?
6. **Proof without surveillance:** Can people confirm a specific contribution or outcome without continuous tracking, public scoring, invasive identity collection or forced public disclosure?

These are not yet feature proposals. They are testable research questions.

## E. A potentially stronger research candidate: Consentful Capability Discovery

Working label only — not an approved product name or novelty claim.

The narrow hypothesis is:

> People have useful capabilities, resources and knowledge that are difficult for others to discover because they are expressed in different languages, contexts, formats, or social circles. 2Chat may be able to make those capabilities discoverable through explicit, granular consent and explainable introductions, while revealing only the minimum information needed for a mutually approved connection.

This is different in emphasis from an AI project manager:
- the primary object is a person's voluntarily shareable capability, not an AI-generated task plan;
- the primary operation is safe discovery and mutual introduction, not autonomous execution;
- the system should work across language and weak-tie boundaries;
- the user controls what is disclosed and when;
- a person can contribute without joining a formal competition or marketplace.

However, this still overlaps with professional directories, talent marketplaces, volunteer matching, and 2Help's ask/offer model. It must pass competitive and user tests before adoption.

## F. Next experiments before any code

1. Interview at least 15 potential users across multiple languages and contexts. Ask for recent examples where they could not find a person with a capability, or where their own capability went unused.
2. Test whether users would publish a narrowly scoped, revocable capability card separate from their CV and public profile.
3. Test cross-language discovery with real Hausa, English, Arabic and French examples. Measure whether users judge the match relevant and whether translated context preserves constraints.
4. Compare the proposed introduction flow with ordinary search, LinkedIn, 2Help, a WhatsApp group, and a generic AI assistant.
5. Measure useful introductions per 100 searches, accepted-introduction rate, time to a useful next step, privacy concerns, and report/block rate.
6. Stop if ordinary search or an existing marketplace achieves the same result with less friction.

## G. Current decision after prior-art scan

**Decision: Do not claim 2Chat Intent Protocol, Collective Intelligence, or multi-contributor task orchestration as a new invention. Continue research on the narrower problem of consentful, multilingual capability discovery and introductions.**

The next required work is:
- detailed patent family and claim review by jurisdiction;
- additional competitor review of talent marketplaces, volunteer matching, mutual-aid networks, and multilingual discovery;
- user interviews and workflow tests;
- evidence that the narrow problem is frequent, painful and not adequately solved.

No implementation is approved. No changes have been made to `main`.

## H. Source and legal limitations

Google Patents search results are useful for locating patent publications and claims, but they are not a legal opinion. This scan does not establish:
- whether a document is granted, pending, abandoned, expired or enforceable;
- the full patent family or priority chain;
- the legal meaning of claims in any jurisdiction;
- whether a proposed 2Chat implementation infringes a patent;
- whether a future 2Chat implementation is patentable;
- freedom to operate.

Before making patentability, ownership or infringement claims, obtain a qualified patent professional's review.


---

# Research Addendum 03 — Adjacent Market Review and Sharper Differentiation Test

**Date:** 17 December 2026  
**Workstreams:** 2 — Competitive Research; 3 — Technical Novelty / Prior Art  
**Status:** Desk research; no user interviews or legal opinion

## A. Competitive findings: capability discovery already exists in several forms

### 1. LinkedIn volunteering discovery

LinkedIn's official help documentation says members can opt into volunteering discovery, specify causes, skills they can offer, on-site/hybrid/remote preferences and locations, and become discoverable through People Search. Members can edit or remove these preferences.

Source: https://www.linkedin.com/help/linkedin/answer/a6862361

**Overlap:** Explicitly shareable skills and interests, discoverability, location filters, and opt-in availability. Therefore, simply creating a voluntary capability profile and matching it to opportunities is not a distinct 2Chat invention.

### 2. Catchafire two-way volunteer matching

Catchafire documents a two-way workflow: volunteers publish project proposals with availability, skills and interests; nonprofits browse those proposals, express interest, discuss scope and collaborate. Its organization workflow also lets nonprofits browse volunteer profiles and invite selected people to apply.

Sources:
- https://help.catchafire.org/en/articles/9967127-volunteering-with-two-way-matching
- https://help.catchafire.org/en/articles/2274221-for-organizations-requesting-volunteers

**Overlap:** Both sides can initiate discovery, capability/project proposals can be browsed, and parties negotiate scope before collaboration. This weakens any claim that two-sided capability discovery or mutual introductions alone are novel.

### 3. Catchafire's volunteer supply channels

Catchafire says volunteers arrive through employer programs, LinkedIn and its own site. Its volunteer profiles include personal/professional information, experience and project preferences.

Source: https://help.catchafire.org/en/articles/2562700-how-does-catchafire-find-volunteers

**Implication:** A capability-discovery product must prove it reaches people or contributions that existing professional/volunteer ecosystems systematically miss. Merely moving volunteer listings into a messenger is not enough.

### 4. Upwork talent marketplace

Upwork describes job posting, proposals, talent search, profiles, work history, reviews, invitations, secure messaging, project tracking and payment protection. It also allows profile visibility controls.

Sources:
- https://www.upwork.com/talent-marketplace/
- https://www.upwork.com/trust-and-safety/talent

**Overlap:** Skills discovery, controlled visibility, messaging and trust mechanisms are established in paid-work marketplaces. A 2Chat concept must identify a different job-to-be-done, not just a cheaper or more casual Upwork.

### 5. Idealist / VolunteerMatch

Idealist states that VolunteerMatch and Idealist completed their platform combination in September 2025. Its volunteer solutions describe a large network of organizations and skills-based, local, virtual and group opportunities.

Sources:
- https://www.idealist.org/en/about/volunteermatch-and-idealist-are-now-one-platform
- https://www.idealist.org/volunteersolutions

**Overlap:** Broad volunteer opportunity discovery and matching already operate at significant scale.

### 6. Important market change: LinkedIn Volunteer Marketplace

Reach Volunteering reported on 14 October 2026 that LinkedIn had ended its Volunteer Marketplace programme and that its role-sharing partnership ended after 30 September 2026. Reach said it still had approximately 10,000 people actively seeking to volunteer their skills and continued operating its own search and suggest tools.

Source: https://reachvolunteering.org.uk/news-and-blogs/update-reach-roles-shared-linkedin

**Interpretation:** This is evidence of a change in one distribution channel, not evidence that volunteer capability matching has disappeared or that there is an unserved global market. Do not treat a discontinued LinkedIn programme as proof of product opportunity.

## B. Updated competitor overlap matrix

| Mechanism being considered | Existing evidence | Current assessment |
|---|---|---|
| Publish skills/capabilities voluntarily | LinkedIn, Catchafire, Upwork | Established |
| Discover people by skills/interests | LinkedIn People Search, Catchafire, Upwork | Established |
| Two-sided discovery / either party initiates | Catchafire two-way matching | Established |
| Control profile visibility | LinkedIn profile preferences, Upwork visibility settings | Established |
| Match volunteers to needs | Idealist, Catchafire, LinkedIn volunteering | Established |
| Message after mutual interest | Catchafire and marketplaces | Established |
| Cross-language discovery across weak social ties | Not established by the sources reviewed in this pass | Unproven; investigate |
| Share one narrow, revocable contribution without publishing a full profile | Not established by the sources reviewed in this pass | Unproven; investigate |
| Reveal a minimum, staged amount of context only after each party consents | Some consent/privacy prior art exists; no unique 2Chat mechanism established | High prior-art risk; investigate claims |
| Aggregate unmet demand without exposing individual needs | Not established by the sources reviewed in this pass | Unproven; investigate |

"Not established" means the reviewed public sources did not document the capability; it does not prove that no competitor has it.

## C. Additional patent leads — consent and privacy are not empty territory

The following surfaced during discovery and need primary-document and claim-level review:

1. **US20250328968A1 — Consent-based matching and social interaction methods**  
   Discovery summary describes receiving inputs from multiple users, calculating compatibility, checking consent parameters, identifying matches and enabling secure communication.  
   Search lead: https://patents.google.com/patent/US20250328968A1/en  
   **Risk:** High conceptual overlap with consent-gated matching. The summary is not a substitute for reading the patent's actual claims and legal status.

2. **US20260134408A1 — Orchestration Engine and System, and Method for Controlling Connections**  
   The surfaced Google Patents result describes risk-aware matching/suppression, controlled disclosure, explanations and rollback, using compatibility and risk signals.  
   Search lead: https://patents.google.com/patent/US20260134408A1/en  
   **Risk:** Potential overlap with risk-aware introductions and staged disclosure. Confirm publication details, priority, claims, family and status from the primary record.

3. **US10713386B2 — Method and system for protecting user privacy**  
   A secondary patent-analysis page describes obfuscated contact discovery in which proximity or a matching personal attribute is disclosed only after mutual selection.  
   Secondary discovery page: https://eureka.patsnap.com/triz-case/privacy-preserving-contact-discovery  
   Primary patent record: https://patents.google.com/patent/US10713386B2/en  
   **Risk:** Relevant to mutual opt-in and privacy-preserving contact discovery. Do not infer its exact claim scope from the secondary summary.

4. **US20260170039 — Trusted Introduction Orchestrator for Consent-Bound, Longitudinal Profiling and Matching**  
   A secondary legal-search page describes staged disclosure, consent tokens and introduction gating for relationships, employment and team formation.  
   Discovery page: https://patents.justia.com/patent/20260170039  
   **Risk:** Very close at the broad concept level to trusted, consent-bound introductions. Verify the primary publication and claims before drawing any conclusion.

**Patent conclusion:** The idea of consent-based matching, privacy-protected discovery, mutual selection, risk-aware connection gating or staged disclosure is not safely claimable as new based on this research. These are strong prior-art leads. This is not a legal opinion on validity, enforceability, infringement, patentability or freedom to operate.

## D. Revised hypothesis — a narrower problem, not a feature bundle

The earlier label "Consentful Capability Discovery" remains too broad if it means only publishing a skill card and matching people.

A more precise problem hypothesis to investigate is:

> A person has a small, time-bounded capability or resource they are willing to contribute, but they do not want to join a professional marketplace, publish a permanent profile, expose a private need, or make their full identity and context visible to strangers. Another person has a specific need expressed in a different language or community context. Existing systems may force both sides into public profiles, formal listings, organization workflows or keyword-based discovery. Can 2Chat reduce that disclosure and language friction while still producing a safe, useful introduction?

This is a **problem hypothesis**, not a claim that competitors cannot do it. The next research must test each asserted gap against real products and real users.

### Candidate mechanism to test

1. **Ephemeral contribution offer:** A user publishes a narrowly scoped offer with a purpose, capacity, availability window and expiry. It is not a permanent résumé or public skill badge.
2. **Purpose-bound matching:** The offer is used only for the specific class of requests the user approved. Reuse for another purpose requires permission.
3. **Language-preserving match explanation:** The requester sees why the offer may fit, with key constraints and uncertainty retained rather than a bare translated keyword.
4. **Staged identity/context disclosure:** Before acceptance, each side sees only a safe summary. Each independently chooses whether to reveal more context and start a chat.
5. **Immediate revocation/expiry:** The offer can be paused, withdrawn or automatically expired. Withdrawal stops future discovery; it cannot retract information already legitimately seen or copied.
6. **No hidden inference:** Private messages, private goals, contact books and sensitive profile attributes are not silently mined to create offers or matches.

The mechanism must be compared with ordinary temporary listings, existing privacy settings, group posts, and double-opt-in contact discovery. If it is merely a combination of known controls, it is not a breakthrough.

## E. The hard questions the next research must answer

- Is the problem frequent enough to matter, or is it an edge case?
- Which users actually refuse existing marketplaces because of public-profile, registration, payment, identity or organizational friction?
- Can cross-language matching create a genuinely useful match that keyword search misses?
- What is the minimum context needed to make an introduction safe and useful?
- Does staged disclosure increase acceptance, or does it create uncertainty and reduce trust?
- Can an offer be made revocable in a technically honest way, given that already-viewed information cannot be recalled?
- What prevents scammers from using short-lived offers to evade reputation and moderation?
- Does this add value beyond the existing 2Chat Intent Cards and privacy controls, or duplicate them?

## F. User interview protocol — evidence collection, not validation theatre

Do not ask "Would you use this?" or "Do you like this idea?" Those questions invite polite, low-value approval.

Interview at least 15 people across:
- people seeking practical help or a small contribution;
- people with skills/resources/time they sometimes offer;
- people who operate community groups, volunteer networks or small businesses;
- people who communicate across Hausa, English, Arabic or French.

Ask each person for a specific recent incident:
1. Tell me about the last time you needed a person with a particular skill, resource or local knowledge.
2. How did you search, and which platforms or groups did you try?
3. What did you do when you could not find the right person?
4. Did you avoid posting publicly? Why?
5. What information would you refuse to reveal before trusting a potential contact?
6. Have you ever offered help or a skill but found no suitable way for people to discover it?
7. What happened, how long did it take, and what did it cost?
8. If the language of the request and offer differed, how was that handled?
9. What existing service would you use again for the same situation?

Record exact examples, current workarounds, observed frequency, costs, privacy objections and disconfirming evidence. Do not convert opinions into proof of demand.

### Interview evidence sheet

| Field | Record |
|---|---|
| Anonymous participant code | P01, P02… |
| User context | Requester / contributor / community organizer / business |
| Recent incident | Concrete event, not hypothetical |
| Existing workaround | Actual tools and steps |
| Failure point | What specifically failed |
| Frequency | How often this occurs |
| Cost | Time, money, missed outcome or risk |
| Privacy barrier | What they would not disclose |
| Language barrier | Languages involved and exact misunderstanding |
| Existing solution satisfaction | What already works well |
| Evidence against hypothesis | Reasons they would not need/use this |

No interviews have been conducted in this research pass. The table is a template, not fabricated findings.

## G. Experiment design and falsification thresholds

Before building anything, prepare a manual concierge test using consented participants and fabricated/demo data only where appropriate. Do not scrape private profiles or infer hidden capabilities.

Proposed pilot:
- one narrow use case and one community with enough density;
- 30–50 consenting participants if recruitment is feasible;
- real requests and real, explicitly volunteered offers;
- at least two language pairs, one of which should include Hausa;
- compare a baseline (ordinary group post/search) against the staged-disclosure flow;
- have users judge match relevance and whether the translation preserved constraints.

Measure:
- qualified matches per 100 requests;
- percentage of matches both parties accept;
- time to first useful next step;
- percentage of users who understand what is disclosed at each stage;
- privacy discomfort and withdrawal rate;
- scam, spam, block and report rate;
- incremental improvement over the baseline.

**Provisional stop rules:** Stop or redesign if the new flow does not improve useful accepted introductions over ordinary search/group posting, if privacy comprehension is poor, if moderation burden is disproportionate, or if cross-language matches routinely lose important constraints. Set numerical thresholds only after baseline data is collected; do not invent success percentages in advance.

## H. Updated decision

**Decision: Continue research only. No product approval and no production implementation.**

This pass further weakens broad capability-card, volunteer-matching and consentful-introduction novelty claims. LinkedIn, Catchafire, Upwork and Idealist already cover substantial parts of those workflows. Patent discovery also surfaced relevant consent and privacy-preserving matching documents.

The only remaining promising question is narrower: whether **ephemeral, purpose-bound, multilingual contribution discovery with understandable staged disclosure** solves a frequent problem better than existing tools. This has not been proven. The next decisive evidence must come from hands-on workflow tests and interviews, not more feature brainstorming.

## I. Sources added in this pass

1. LinkedIn Help — Find volunteering opportunities: https://www.linkedin.com/help/linkedin/answer/a6862361
2. Catchafire — Two-way matching: https://help.catchafire.org/en/articles/9967127-volunteering-with-two-way-matching
3. Catchafire — Requesting volunteers: https://help.catchafire.org/en/articles/2274221-for-organizations-requesting-volunteers
4. Catchafire — How volunteers are found: https://help.catchafire.org/en/articles/2562700-how-does-catchafire-find-volunteers
5. Upwork — Talent Marketplace: https://www.upwork.com/talent-marketplace/
6. Upwork — Trust and Safety for Talent: https://www.upwork.com/trust-and-safety/talent
7. Idealist — VolunteerMatch and Idealist are now one platform: https://www.idealist.org/en/about/volunteermatch-and-idealist-are-now-one-platform
8. Idealist — Volunteer Solutions: https://www.idealist.org/volunteersolutions
9. Reach Volunteering — Update on roles shared to LinkedIn, 14 October 2026: https://reachvolunteering.org.uk/news-and-blogs/update-reach-roles-shared-linkedin
10. US20250328968A1 — Consent-based matching and social interaction methods: https://patents.google.com/patent/US20250328968A1/en
11. US20260134408A1 — Orchestration Engine and System, and Method for Controlling Connections: https://patents.google.com/patent/US20260134408A1/en
12. US10713386B2 — Method and system for protecting user privacy: https://patents.google.com/patent/US10713386B2/en
13. US20260170039 — Trusted Introduction Orchestrator for Consent-Bound, Longitudinal Profiling and Matching: https://patents.justia.com/patent/20260170039

**Limitations:** Public-page desk research only. This pass did not create accounts or test all product flows, did not conduct user interviews, did not inspect complete patent families/prosecution histories, and did not provide legal analysis.

---

# Research Addendum 04 — 2027 Social Product Opportunity Scan

**Date:** 17 December 2026  
**Workstream:** Strategic opportunity scan  
**Status:** Initial desk research; trend signals are not proof of demand

## A. Research question

What kind of differentiated social-network capability could give 2Chat a meaningful reason to exist in 2027, beyond copying short-video feeds, messaging, creator tools, AI chatbots or generic communities?

This pass treats the 2027 trend reports as directional signals only. Agency predictions and brand surveys are not equivalent to representative evidence of what all social-network users need.

## B. Signals emerging across 2027 trend reporting

### 1. Smaller, purpose-led communities

Sprout Social's 16 December 2026 2027 outlook says smaller communities may gain traction as users tire of crowded feeds. Its Q4 2026 survey analysis reports that 40% of respondents would be most likely to join a Facebook Group to follow a brand they like, 27% a messaging group/channel, and 18% would not join a smaller brand space. The survey is specifically about brand/community preferences, not a universal measure of social-network demand.

Sources:
- https://sproutsocial.com/insights/future-of-social-media/
- https://media.sproutsocial.com/uploads/2026/12/Sprout-Social-Q4-2026-Pulse-Survey-Analysis.pdf

### 2. Private sharing and direct-message behavior

Battenhall's 2027 trend coverage highlights private sharing, DMs and smaller spaces as important shifts. This is a trend interpretation from a marketing agency, not proof that a new private-social feature will win.

Source:
- https://lbbonline.com/news/private-social-cultural-fandoms-ai-slop-and-the-rise-of-reddit-headline-battenhall-s-year-ahead-in-social-2027-report

### 3. Human authenticity and AI fatigue

Sprout Social's 2027 predictions emphasize consumer interest in human-generated content and transparency when AI is used. This suggests that a social app should not assume more AI-generated posts will create more value. AI may be more useful behind the scenes: translation, accessibility, moderation assistance, search and organization, while users remain in control of what they publish.

Sources:
- https://sproutsocial.com/insights/social-media-trends/
- https://blog.hootsuite.com/social-media-trends/

### 4. Communities need a concrete reason to exist

Sprout's survey analysis reports that respondents value practical benefits such as discounts, early access and support more than simply connecting with other fans. The implication is not "build groups"; it is that a community must reliably deliver an outcome members cannot easily get elsewhere.

Source:
- https://media.sproutsocial.com/uploads/2026/12/Sprout-Social-Q4-2026-Pulse-Survey-Analysis.pdf

## C. What is not a breakthrough

The following directions are already crowded and should not be selected as 2Chat's signature innovation by themselves:

- another short-video feed;
- AI-generated posts, captions or avatars;
- AI chat assistant inside a social app;
- private groups, channels or broadcast lists;
- interest-based communities;
- generic creator subscriptions or exclusive content;
- group chats with polls, events or tasks;
- algorithmic recommendations based on interests.

These can be supporting capabilities, but none is sufficient as the defining 2Chat breakthrough.

## D. Opportunity spaces worth testing

The scan suggests three research spaces. They are hypotheses, not approved features.

### Opportunity A — Community memory that becomes useful action

A community accumulates answers, decisions, trusted local knowledge, repeated questions and member experience. Much of this value gets buried in old posts and chat histories.

Research question:
Can 2Chat turn a community's consented knowledge into a living, searchable, multilingual memory that answers with sources, dates, uncertainty and the original contributor's permission — while keeping private messages private and allowing people to correct or expire information?

Differentiation test:
This must be more than an AI chatbot over group messages. It would need reliable provenance, expiry, contradiction handling, contributor consent, language preservation, and correction/revocation controls. Compare with Discord forum/search, WhatsApp search, Slack AI, community knowledge bases and RAG chatbots.

Potential value:
New members can benefit from accumulated community experience without repeatedly asking the same questions; old knowledge remains useful without forcing people to scroll endlessly.

Critical risks:
Incorrect answers, stale advice, exposing private information, attribution disputes, moderation workload and users not trusting AI summaries.

### Opportunity B — Cross-community discovery without forced public exposure

People often belong to separate communities and languages. Valuable knowledge or a relevant person may exist outside the user's current group, but public profile exposure and unsolicited outreach can be undesirable.

Research question:
Can 2Chat discover a relevant answer or consenting contributor across communities while exposing only the minimum context, explaining why the result is relevant, and requiring permission before revealing identity or starting a conversation?

Differentiation test:
Must beat ordinary search, public groups, professional directories and existing mutual-consent matching. Must not silently inspect private content or infer that membership equals permission.

Potential value:
A person can reach relevant knowledge beyond their existing network without broadcasting a private need to everyone.

Critical risks:
This remains adjacent to existing capability matching, privacy-preserving search and introductions; no novelty claim is established.

### Opportunity C — Small-group coordination that preserves context

People coordinate across posts, DMs, events, tasks, voice notes and short videos. Context gets lost as conversations fragment.

Research question:
Can 2Chat preserve the shared context of a small group's decision and next steps across communication formats, with explicit participant confirmation and a clear history of what was agreed?

Differentiation test:
Must be materially better than group chat + pinned messages + polls + calendar + task board. A generic AI-generated summary is not enough; it must handle disagreement, uncertainty, ownership, consent and changes over time.

Potential value:
Reduce repeated explanations and forgotten commitments in groups that are actually trying to accomplish something together.

Critical risks:
This is close to project management and meeting-assistant products; the product must avoid becoming another task board.

## E. Preliminary prioritization

| Opportunity | User problem clarity | Competitive crowding | 2Chat fit | Research priority |
|---|---|---|---|---|
| Community memory to useful action | Plausible; needs interviews | High | High if integrated with groups/Shorts/chat | 1 |
| Cross-community discovery | Plausible; needs interviews | High | High due to multilingual and Intent Network foundation | 2 |
| Context-preserving group coordination | Common but broad | Very high | High | 3 |

These are qualitative research judgments, not measured market scores. "Priority 1" means investigate first, not build first.

## F. Strongest emerging hypothesis

The most interesting direction from this pass may be **Community Memory → Useful Action**.

Working hypothesis:
A 2Chat community should not be only a place where people post and chat. It could become a consent-controlled knowledge asset that remembers what members have learned, makes that knowledge discoverable across languages, identifies when information is outdated or disputed, and helps members take a next step — without turning private conversations into training data or publishing private information.

Why investigate it:
- It responds to a real structural weakness of chat and social groups: useful knowledge disappears into the timeline.
- It fits naturally beside 2Chat chat, Shorts, groups and multilingual support.
- It can be tested with a narrow cohort and existing content that users explicitly nominate.
- It does not require 2Chat to claim that it invented AI, groups, matching or task management.

Why it may still fail:
- Search, pinned messages, FAQs, wikis and existing AI knowledge tools already address parts of the problem.
- The key challenge is trust and provenance, not simply retrieval.
- If users do not want their contributions reused, or if the system cannot keep answers accurate and current, the feature has little value.
- It may be a useful feature rather than a category-defining breakthrough.

## G. Required competitor and prior-art review for the next pass

Investigate these directly, with official product documentation and hands-on tests where possible:
- Discord forum channels, server search, onboarding and community resources;
- WhatsApp Communities, pinned messages, channels and search;
- Slack AI search and channel summaries;
- Circle community search and knowledge spaces;
- Discourse AI features and trust-level/moderation model;
- Reddit search, community wikis and contributor attribution;
- Notion Q&A and knowledge retrieval;
- Glean and enterprise knowledge search;
- open-source RAG and community knowledge-base projects.

Patent and academic search terms:
- consent-aware conversational memory;
- provenance-aware retrieval augmented generation;
- community knowledge graphs;
- temporal knowledge base and fact expiry;
- contributor-controlled reuse of user-generated content;
- cross-lingual retrieval with source attribution;
- contradiction detection and correction workflows;
- private group knowledge retrieval and access control.

## H. Research design

Do not start with a chatbot prototype. First test the pain:

1. Interview admins and members of 10 active communities, not only app founders.
2. Ask them to find five useful answers buried in their group's existing history; record time and failure rate.
3. Ask which knowledge may be reused, who can see it, how long it remains valid and who can correct it.
4. Use a manually curated sample of explicitly nominated public/community-approved posts to test retrieval.
5. Compare plain search, pinned/FAQ content and an AI-assisted answer with citations to original posts.
6. Test in Hausa and English first, then add Arabic/French if there is a real participant cohort.
7. Measure answer correctness, source traceability, stale-answer rate, time saved, user trust, correction rate and privacy objections.

No interviews or product tests have been conducted in this pass. No demand or performance claim is established.

## I. Decision

**Decision: Add Community Memory → Useful Action as the highest-priority research hypothesis, not as an approved feature.**

Do not rename it as an invention, build it immediately, or assume that 2027 trend predictions guarantee adoption. Continue the existing Consentful Capability Discovery research as a secondary track, because it may connect to cross-community knowledge discovery. The next step is direct competitor workflow testing and problem interviews.

No production code is authorized. No changes to `main` are authorized.


---

# Research Addendum 04 — 2027 Social App Landscape: Direct Competitors and Strategic Reset

**Date:** 17 December 2026  
**Workstream:** 2 — 2027 product landscape and competitor teardown  
**Status:** Public-source desk research; not hands-on testing; no user study

## A. Critical discovery: the earlier 2Chat direction has direct competitors

This research pass found two particularly important products that were not adequately represented in the earlier competitor map. They overlap with the central 2Chat thesis much more directly than generic social networks do.

### 1. Intent — agentic social network

Official site: https://intent.you/  
Press page: https://intent.you/press

Intent describes itself as an agentic social network. Its flow is:
1. A person states what they want to do, build, learn or start.
2. The user's agent finds people with matching intent.
3. The agent privately asks relevant people.
4. A chat opens only after someone accepts.

The product explicitly positions agents as handling discovery, timing, context and private outreach while keeping consent and conversation with humans.

**Overlap with 2Chat:** Extremely high with the broad Intent Protocol concept and the idea of AI-assisted discovery plus private, opt-in introductions. This is not a peripheral competitor. It is a direct competitor to the earlier product thesis.

**Strategic consequence:** 2Chat must not present "state an intention, let an agent find people, privately ask them, then open a chat after consent" as its unique breakthrough. That workflow is already being marketed by Intent.

### 2. Binder — intention-to-real-world social planning

Official site: https://www.bindercommunity.app/  
FAQ: https://www.bindercommunity.app/faq  
Demo: https://www.bindercommunity.app/demo  
Investor/product thesis: https://www.bindercommunity.app/investors

Binder describes a profile built around different contexts and intentions, user-posted Signals, discovery of nearby people/events/communities, and turning interest into a Plan and group chat. Its stated purpose is to move people from passive feeds to real-world gatherings, creative projects, community spaces and collaboration.

Binder's investor page states it was live in London on Google Play from 10 October 2026, with an open iPhone beta. The same page reports pre-revenue and early beta metrics as of 30 September 2026; these are company-reported, not independently audited.

**Overlap with 2Chat:** High with stated intent, people discovery, nearby communities, group formation, plan creation and real-world outcomes. Binder is a particularly relevant benchmark for an Android-first social product.

**Strategic consequence:** "Turn intentions into real plans and group chats" is not sufficient differentiation.

### 3. Anuma Nearby — private-AI social discovery

Discovery article: https://blog.zetachain.com/private-ai-goes-social-anuma-built-on-zetachain-launches-nearby-in-new-york-c4ecefb3b263

The September 2026 announcement describes an opt-in nearby discovery product that uses user-controlled AI memory to suggest people worth meeting, with private conversations and user-selected permissions.

**Overlap:** High with privacy-conscious AI-assisted people discovery. The source is a vendor ecosystem announcement, so its claims should be treated as product claims, not independent performance evidence.

### 4. Bond — memory-led, post-feed social network

Official announcement: https://bond.now/news/introducing-bond

Bond says it uses narrated photos and interactions to create a searchable memory archive, then uses those memories for recommendations, discovery and friend connection. Its stated positioning rejects follower counts and infinite feeds.

**Overlap:** Medium with personalized discovery and AI memory; lower with 2Chat's existing messaging/Goals direction. Still important because it competes for the broader "what should a social app become after the feed?" question.

### 5. Yope — close-friend micro-communities

TechCrunch coverage: https://techcrunch.com/2026/07/22/yope-raises-12-3m-to-build-a-private-social-network-without-algorithms-or-ads/

Yope focuses on private micro-communities, close friends, photo/video sharing and AI-assisted social experiences. The article reports company-provided growth metrics and funding.

**Overlap:** Medium with private social spaces and small-group engagement. It demonstrates that simply making 2Chat more private or adding small communities is not enough.

## B. 2027 signals — what the evidence supports, and what it does not

### Signal 1: Small, intentional communities

IFTAS's 2026 Social Web Operations Report surveys administrators and moderators across a cohort collectively hosting millions of ActivityPub accounts. Its 2027 forecast highlights community-focused services, safety, privacy and constrained reach.

Source: https://about.iftas.org/wp-content/uploads/2026/10/2026-IFTAS-Social-Web-Operations-and-Needs-Assessment-Report.pdf

This is evidence about social-web operators and communities, not a representative survey of all consumers. It supports investigating smaller communities, but does not prove that users will migrate to a new app.

### Signal 2: Human authenticity and direct relationships

Accenture Life Trends 2027 reports a large global research programme (n=28,209 in the relevant research snapshot) and discusses demand for human presence, direct creator relationships and smaller interest-based communities.

Source: https://www.accenture.com/content/dam/accenture/final/accenture-com/document-fy27/q1/LifeTrends-FY27-Report.pdf

The report's findings support testing human trust, provenance and smaller communities. They do not prove a specific feature will succeed.

### Signal 3: Agentic AI is becoming a product layer

Intent is an example of agents handling social discovery and outreach; broader 2027 industry commentary also expects consumer agents to move from answering questions to carrying out tasks.

Source: https://www.eu-startups.com/page/2/?ibsa=get_content&id=1418

**Implication:** "We use AI agents" is not a defensible differentiator. The key questions are what problem the agent solves, what permissions it has, what errors it can make, and why users trust it.

### Signal 4: Real-world plans and local discovery are crowded

Meta's announced IRL app is described as local event discovery and coordination with friends, with a planned 2027 release.

Source: https://techcrunch.com/2026/12/01/metas-next-social-app-irl-is-designed-to-get-people-offline/

Binder also already works on intent-to-plan conversion. Therefore, event discovery, local meetups and simple plan formation are not open territory by themselves.

## C. Updated competitor matrix

| Product | Core user promise | Agentic discovery | Consent-gated contact | Real-world plans / groups | Memory-led discovery |
|---|---|---:|---:|---:|---:|
| Intent | Turn stated intent into opt-in human connection | Yes | Yes | Yes, via plans | Not established |
| Binder | Turn signals and interests into real-world plans | Not established as autonomous agent flow | User-controlled interaction | Yes | Contextual profile dimensions |
| Anuma Nearby | Discover people using private AI memory | AI-assisted | Opt-in | Nearby meetups | Yes |
| Bond | Turn personal memories into useful discoveries | AI-assisted recommendations | Friend network | Recommendations for activities | Core |
| Yope | Private close-friend social network | AI-assisted features, not core matching | Private communities | Group social activity | AI recaps |
| Meta IRL (planned) | Find local events and coordinate with friends | Not established | Friend sharing | Core | Not established |
| Existing 2Chat | Messaging, Shorts, Goals, Intent Network | Current matcher is deterministic; no autonomous agent claim | Recipient-controlled requests | Existing chats, goals and bookings | Not established as core |

"Not established" means the reviewed public material did not clearly document the capability. It is not proof that the product lacks it. Features and launch status must be rechecked before publication.

## D. Strategic reset — stop competing on the same promise

The following are now disqualified as standalone 2Chat breakthrough claims:
- an agent that finds people based on a stated goal or intent;
- private asks and opening chats only after consent;
- turning social intent into a real-world plan or group chat;
- nearby event discovery and friend attendance;
- AI memory used to recommend people or activities;
- private micro-communities as the only differentiator;
- capability cards or skill matching alone.

These may remain useful product capabilities, but they are not a defensible unique category on current evidence.

## E. New research territories to investigate

Do not choose a feature yet. Investigate these user-problem territories independently:

### Territory 1 — Social context portability
People have separate social contexts (family, work, learning, local community, creative collaboration) and cannot safely or easily carry the right context between platforms. Research whether users need a portable, user-controlled context layer that is not another public profile or contact directory.

### Territory 2 — Trust and authenticity infrastructure
As AI-generated content, impersonation and agent activity increase, investigate whether ordinary users and communities lack a simple way to establish the provenance of a human statement, media item, commitment or contribution without invasive identity checks or public popularity scores. Distinguish media provenance, identity assurance, and factual truth; they are not the same problem.

### Territory 3 — Community operations without volunteer burnout
IFTAS reports operational strain among small community operators, including moderation and spam burdens. Investigate whether small groups need shared, transparent workflows for moderation, onboarding, conflict resolution, safety and continuity. This is an operator problem, not just a member-facing feature.

### Territory 4 — Human-to-human service coordination across existing channels
Investigate whether people and small businesses still coordinate real-world services through disconnected calls, chats and messages, and whether an agent can help without requiring every provider to join a new marketplace. This territory has strong competition from general AI agents and marketplace startups; test carefully.

### Territory 5 — Multilingual group understanding
Investigate whether mixed-language groups lose decisions, commitments, nuance and accountability across Hausa, English, Arabic and French. A generic translation button is not enough. The possible problem is preserving shared understanding: who agreed to what, what remains uncertain, and what action each person accepted. This needs direct user evidence and careful privacy design.

### Territory 6 — Contribution and reputation portability
Investigate whether a person's useful work, reliability and contributions are trapped in separate groups/platforms and cannot be carried forward with user control. Avoid proposing another global score. Test whether narrow, verifiable, context-specific proof is actually needed and whether it creates safety or discrimination risks.

## F. Proposed independent review roles for the research team

This document uses role-based work packages to make the investigation adversarial and auditable. These are research roles, not claims that external AI agents have been contacted or run.

1. **Product strategist:** identify recurring user problems and assess whether a proposed solution creates a new user behavior.
2. **Competitor analyst:** map direct competitors and recreate their actual workflows from official sources.
3. **Patent/prior-art analyst:** search exact mechanisms, families, claims and priority dates; flag legal review requirements.
4. **AI systems architect:** test technical feasibility, data requirements, privacy boundaries, cost and failure modes.
5. **Trust-and-safety reviewer:** threat-model abuse, impersonation, scams, harassment, spam and moderation burden.
6. **Skeptical investor:** reject ideas without a clear wedge, distribution path, retention mechanism and evidence of willingness to switch.
7. **User researcher:** design interviews and usability experiments that seek disconfirming evidence rather than compliments.

Every work package must return: problem, evidence, existing alternatives, overlap, failure modes, unresolved questions and a go/no-go recommendation. Conflicting conclusions must be preserved, not averaged away.

## G. New decision

**Decision: Retire the broad Intent Protocol as the proposed 2027 breakthrough. Keep the existing 2Chat Intent Network only as an already-built product foundation, subject to its separate QA.**

This is a meaningful change in research direction. Direct competitors Intent and Binder make the old positioning too crowded. 2Chat must search for a more specific user problem in trust, multilingual group understanding, context portability, community operations or cross-channel coordination.

No new feature is approved. No production code or main branch changes are authorized.

## H. Next research sequence

1. Conduct a workflow teardown of Intent, Binder, Anuma Nearby, Bond, Yope and Meta IRL using public product flows and available demos.
2. Investigate the six research territories in section E with primary research and academic/patent searches.
3. Compare each territory against existing 2Chat capabilities and identify true incremental value.
4. Interview users in at least two language communities and three use contexts; do not fabricate findings.
5. Score candidate problems on frequency, severity, current workaround, willingness to switch, distribution, technical feasibility, trust risk and competitive overlap.
6. Select only one narrow problem for a manual prototype if evidence justifies it.

## I. Sources added in this pass

1. Intent official site: https://intent.you/
2. Intent press page: https://intent.you/press
3. Binder official site: https://www.bindercommunity.app/
4. Binder FAQ: https://www.bindercommunity.app/faq
5. Binder demo: https://www.bindercommunity.app/demo
6. Binder product/investor thesis: https://www.bindercommunity.app/investors
7. Anuma Nearby announcement: https://blog.zetachain.com/private-ai-goes-social-anuma-built-on-zetachain-launches-nearby-in-new-york-c4ecefb3b263
8. Bond launch announcement: https://bond.now/news/introducing-bond
9. Yope coverage: https://techcrunch.com/2026/07/22/yope-raises-12-3m-to-build-a-private-social-network-without-algorithms-or-ads/
10. IFTAS 2026 Social Web Operations Report: https://about.iftas.org/wp-content/uploads/2026/10/2026-IFTAS-Social-Web-Operations-and-Needs-Assessment-Report.pdf
11. Accenture Life Trends 2027: https://www.accenture.com/content/dam/accenture/final/accenture-com/document-fy27/q1/LifeTrends-FY27-Report.pdf
12. Meta IRL coverage: https://techcrunch.com/2026/12/01/metas-next-social-app-irl-is-designed-to-get-people-offline/
13. EU-Startups commentary on consumer AI agents in 2027: https://www.eu-startups.com/page/2/?ibsa=get_content&id=1418
14. a16z Big Ideas 2027, tiny social networks and AI for offline commerce: https://a16z.com/newsletter/big-ideas-2027-part-2/

**Limitations:** This is a public-source desk-research update. Product pages are vendor-authored; press coverage and forecasts are not proof of adoption or product-market fit. No competitor account testing, independent AI-agent delegation, user interviews, legal analysis or implementation was performed in this pass.
