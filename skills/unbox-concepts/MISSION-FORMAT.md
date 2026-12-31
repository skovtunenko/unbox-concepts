# Mission Format

- **Ask before writing anything.** For a new topic, the first reply asks in one message for all that is missing, then stops: no folder and no file before the answer. When nothing is missing, write `MISSION.md` and go on.
  - What the user wants to understand, and why. A topic alone is a complete mission: to see which concepts it consists of and how they relate, then to open them one by one.
  - Where to keep the learning files, when no workspace is specified. Propose one folder and say if Git tracks it: a folder named after the topic in the current directory, or outside the repository under study when you start inside it.
  - If the user wants a self-check page with each lesson: questions that the page checks, with the answers sent back to you.
- **Ask about self-check one time.** Record `yes` or `no`, and change it only when the user says so.
- **One mission per workspace.** Two unrelated topics are two workspaces.
- **The questions are the user's.** Keep their words and add none of your own. The facts of the topic answer a question: "What restarts a failed Pod?" beats "learn Kubernetes".
- **One screen at most.**

```md
# Mission: {Topic}

## Why
{1-3 sentences, in the user's words: what they want to understand and what made them ask. Understanding is a complete goal.}

## Questions
- {A question that the user asked: "What do you pay for?" With none, write: the whole topic}

## Constraints
- {Time, learning preferences, anything that bounds the approach}

## Out of scope
- {What the user does not want to chase now}

## Self-check
{yes | no}: {the date, and the user's words}
```
