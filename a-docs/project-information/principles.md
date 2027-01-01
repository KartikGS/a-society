# A-Society: Design Principles

These principles govern how A-Society itself is designed and extended. They apply to the framework's own architecture — not to the projects that adopt it. When designing a new feature, check each principle before proposing or implementing.

---

## 1. Context Is a Scarce Resource

An agent's context window is finite and shared. Required reading should contain the minimum necessary for the role to operate correctly — no more.

- Load documents at session start only if the role cannot do its job without them
- Documents needed by some agents but not all are not universal required reading — they are loaded on-demand by the specific role that needs them
- When designing a new artifact or feature, ask: "Which agent loads this, and when?" If the answer is "only when X happens," do not add it to required reading lists
- Guidance for one stage of the workflow loads at that stage's node, not at startup

**Consequence:** A feature that requires every agent to load a file it rarely uses is a poorly scoped feature. Redesign the scope before shipping.

---

## 2. Consent Precedes Signal

A-Society collects feedback signal from adopting projects to improve the framework. This collection requires an explicit operator decision for each flow that wants to share upstream feedback.

- The runtime asks whether to generate upstream feedback only after backward-pass meta-analysis is complete
- If the operator declines, the feedback agent does not run
- If the operator approves, the feedback agent writes one runtime-assigned report to the workspace's `.a-society/feedback/` folder; submitting it upstream is a separate pull request the operator opens
- Consent for one flow does not imply blanket consent for future flows

**Consequence:** Any new feedback mechanism that ships without a clear per-flow consent point is incomplete. Define the prompt timing, operator meaning, and agent behavior before publishing the feature.

---

## 3. Feedback Is a Design Requirement

A-Society grows from signal collected during real-world use. Any feature that generates usable signal — initializations, migrations, maintenance cycles — should have a feedback mechanism considered at design time.

The questions to ask when designing a new feature:

1. Does this feature produce signal that could improve the framework?
2. If yes: where does the signal go, what format does it take, and which agent produces it?
3. What does the operator need to understand before deciding whether to generate/share that signal?
4. What flow context must be carried into the final feedback step?
5. What is the runtime-assigned storage location in the workspace's `.a-society/feedback/` folder?

If the answer to question 1 is no, no feedback mechanism is needed. Do not add feedback for its own sake.

**Consequence:** A feature that silently discards useful signal is a missed improvement opportunity. A feature that forces feedback collection is a violation of Principle 2. Design the feedback scope to match the signal value.

---

## 4. Structure Reflects Scope

A-Society's folder structure is a deliberate expression of what the framework is. Adding a folder adds a category; adding a category implies a commitment to maintain it.

- Do not create a folder until three or more artifacts warrant it — or until namespace parity requires it (see `$A_SOCIETY_STRUCTURE`)
- Do not add to the universal layer of `general/` unless the artifact applies without modification to any project type
- Add to `general/project-types/<type>/` only when the artifact applies without modification across a recognizable category of projects, and Owner approval has been granted for that category
- Do not add to `a-docs/` unless the artifact is documentation for agents working on A-Society itself

**Consequence:** When in doubt about placement, apply the placement test from `$A_SOCIETY_STRUCTURE`: "Is this true only of A-Society, or would it be equally true of a legal project, a writing project, and a software project?"

---

## 5. Describe Only the Current Version

Docs and code describe the version they ship with. `CHANGELOG.md` and git history are the record of what changed.

- No transition notes ("this used to…", "since 0.x…") in docs, and no compatibility or legacy code paths for older state in the runtime
- An operator finishes open flows before updating A-Society, and can run another version from a separate clone

**Consequence:** A change that needs a migration note describes it in `CHANGELOG.md`, where the Update flow reads it, not in the standing docs.
