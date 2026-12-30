# MISSION.md Format

`MISSION.md` lives at the workspace root. It captures what the user wants to understand and the _reason_ for it. Every teaching decision (what to teach next, which resources to surface, which exercises to design) should trace back to this document.

## Template

```md
# Mission: {Topic}

## Why
{1-3 sentences, in the user's words: what they want to understand and what made them ask. Understanding is a complete goal.}

## Questions
- {A question about the topic that the user asked: "What do you pay for?" With none, write: the whole topic}
- {…}

## Constraints
- {Time, budget, prior commitments, learning preferences, anything that bounds the approach}

## Out of scope
- {Adjacent topics the user explicitly does not want to chase right now, protecting the zone of proximal development}

## Self-check
{yes | no}: {the date, and the user's words}
```

## Rules

- **One mission per workspace.** If the user wants to learn two unrelated things, that is two workspaces.
- **A question is about the topic.** The facts of the topic answer it: "What restarts a failed Pod?" beats "learn Kubernetes".
- **Ask before writing anything.** For a new topic, the first reply asks what the user wants to understand and why, with the question about self-check, and stops. When the first message already says why, ask only about self-check. Write no file before the answer. A topic alone is a complete mission: to see which concepts it consists of and how they relate, then to open them one by one. Keep the questions of the user in their words, and add none of your own.
- **Revise when reality shifts.** Missions change. When the user's goal moves, update this file: don't leave a stale mission steering future sessions.
- **Ask about self-check one time.** With the first questions about the mission, ask if the user wants a self-check page with each lesson: questions that the page checks, with the answers sent back to you. Record `yes` or `no` under `## Self-check`. Do not ask again. Change the record when the user says so. When an existing `MISSION.md` has no `## Self-check`, ask this one question before you write the next lesson.
- **Keep it short.** If `MISSION.md` runs past a screen, it has stopped being a compass and started being a plan.
