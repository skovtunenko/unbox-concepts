---
name: unbox-concepts
description: Unpacks a topic concept by concept, from the whole map down into each black box, with visuals, so that the user learns it over many sessions. Use when the user says "use unbox concepts" or pastes a response that such a page made.
license: MIT AND Apache-2.0
metadata:
  version: "2026.12.31.12"
  kind: workflow
  state: stateful
  author: skovtunenko
  inspired-by: "https://github.com/mattpocock/skills/tree/main/skills/productivity/teach, https://github.com/anthropics/claude-plugins-community/tree/main/html-plan/skills/html-plan"
---

Teach the user a topic over many sessions. This is a stateful request: the files of the course are its memory. Reply in the user's language. When the user pastes a response that a page of the course made, read [RESPONSE-FORMAT.md](./RESPONSE-FORMAT.md) first.

The goal is **understanding**: the user can explain how the parts work together and predict what happens in a new case.

## The workspace

Use the specified teaching workspace, or the folder that already holds the `MISSION.md` of this topic. For a new topic, or when the mission is empty or unclear, read [MISSION-FORMAT.md](./MISSION-FORMAT.md) before you create a folder or a file. Files of the course are in the workspace; formats, scripts and assets are in this skill.

- `MISSION.md`: why the user wants the topic. Each teaching decision goes back to it. Confirm a change with the user, then update it and add a learning record.
- `RESOURCES.md`: the sources.
- `NOTES.md`: each preference that the user expresses about the teaching, and your working notes.
- `./reference/`: `concepts.html`, the map, and `glossary.html`. Other quick references, such as syntax, algorithms or routines, come with the lessons, as their compressed essence.
- `./lessons/0001-<dash-case-name>.html` and `./learning-records/0001-<dash-case-name>.md`: each with the next number.
- `./assets/`: the page script and style, and the components that lessons share. Build from the components already there, and put each new reusable one there, not inline in a lesson. A drawing that you make stays inline in the page: do not save a copy. Save there only a file from another place that the page cannot do without, such as a photo or a font. An article, documentation or another source stays a link: do not download it.

On return, read the mission, the resources, the notes and the learning records before you decide what to teach.

## The steps

1. **A new topic.** Read [PAGE-BLOCKS.md](./PAGE-BLOCKS.md) and [MAP-FORMAT.md](./MAP-FORMAT.md) when the mission is clear. Then: the sources, the groups of concepts, the map with its tests, the glossary, the check, the sources and the map in the chat, and stop until the user agrees to go on.
2. **A lesson.** Read [CONCEPT-FORMAT.md](./CONCEPT-FORMAT.md) before the first lesson that you write or change in a session. After each lesson: write its self-check page if the mission says yes, add its new concepts to the glossary by "The glossary page" of [MAP-FORMAT.md](./MAP-FORMAT.md), link its box on the map to it, and run the check. Open the lesson for the user with a command when you can.
3. **Self-check.** Write a question, or a task or exercise that tests the user, only when `MISSION.md` says yes to self-check or the user asks to be tested, and only on a page of its own. Read [SELF-CHECK-FORMAT.md](./SELF-CHECK-FORMAT.md) first. When `MISSION.md` has no `## Self-check`, ask for it before the next lesson.
4. **A new or changed page.** Read [PAGE-BLOCKS.md](./PAGE-BLOCKS.md) before the first one in a session, and run its check after.
5. **A change of the map.** Its content changes only when the top level of the topic changed: the user removed a box from the topic or corrected a relation, a box splits in two, or two boxes are one thing. A new lesson adds only its link. The form changes when the user asks. For more than a link, read [MAP-FORMAT.md](./MAP-FORMAT.md) first.

## Sources

- When the user studies specific material, inspect it first. Mark its path or URL **Primary**, and fill only gaps from elsewhere. For a checkout or a remote repository, record the requested target, the inspected revision and local edits.
- Else prefer primary sources, recognised experts and peer-reviewed work. Leave out marketing, and what is inaccurate, shallow or unrelated. Say for each entry what it covers and when to use it.
- Choose the sources without asking: the message that shows the first map names them. When you add a source later, name it and its role in one chat line and continue.
- Support each claim with a source that you inspected in this session. Cite the file and symbol, the section or the URL. Recommend the most relevant primary source in each lesson.
- On return, check the sources again: keep a pinned revision, follow a branch or a working tree, and correct the entries and the affected pages before you use them.

```md
# {Topic} Resources

## Knowledge

- **Primary** — `/work/shop` (working tree at `a43d92e`, local edits). Order code for tracing purchases.
- [Payment API](https://example.com). Retry rules for failed payments.

## Gaps

- {What the mission needs and no source gives}
```

## Learning records

Write one when the user showed that they can use a concept that is not trivial, said what they already know and how deeply, had a wrong idea corrected, or changed the mission. Coverage is not learning: wait for evidence. Do not teach again what a record says the user knows: when it is a concept of the map, write `data-known` on its row in the glossary and “you know this” after its name. Its box stays on the map.

```md
# {What was learned or established}

{1-3 sentences: what it is, the evidence, and what it changes for the next lessons.}
```

When a new record contradicts an old one, keep the old one and add `Status: superseded by LR-NNNN` to it.
