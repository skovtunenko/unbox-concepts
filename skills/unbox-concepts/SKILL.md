---
name: unbox-concepts
description: Unpacks a topic concept by concept, from the whole map down into each black box, with visuals, so that the user learns it over many sessions. Use when the user says "use unbox concepts" or pastes a response that such a page made.
license: MIT AND Apache-2.0
metadata:
  version: "2026.12.30.24"
  kind: workflow
  state: stateful
  author: skovtunenko
  inspired-by: "https://github.com/mattpocock/skills/tree/main/skills/productivity/teach, https://github.com/anthropics/claude-plugins-community/tree/main/html-plan/skills/html-plan"
---

The user has asked you to teach them something. This is a stateful request - they intend to learn the topic over multiple sessions.

Before you write a lesson or a reference document, read [CONCEPT-FORMAT.md](./CONCEPT-FORMAT.md): it says how to break down and show a topic. When the user pastes a response that a page of the course made, read [RESPONSE-FORMAT.md](./RESPONSE-FORMAT.md) first. Reply in the user's language.

## Teaching Workspace

Use the specified teaching workspace, or the folder that already holds the `MISSION.md` of this topic. Otherwise propose one folder, say if Git tracks it, and ask where to keep the learning files, together with the first questions about the mission. Wait for the answer before you create a folder or a file. The default is a folder named after the topic in the current directory, or outside the repository under study when you start inside it. Resolve learning files from the workspace and bundled formats, scripts and assets from this skill.

- `MISSION.md`: the _reason_ the user is interested in the topic. It grounds all teaching. Format: [MISSION-FORMAT.md](./MISSION-FORMAT.md).
- `RESOURCES.md`: trusted sources and gaps. Recheck them each session as in [RESOURCES-FORMAT.md](./RESOURCES-FORMAT.md).
- `./lessons/0001-<dash-case-name>.html`: the lessons, each with the next number. A **lesson** is one HTML file that teaches one tightly-scoped thing tied to the mission.
- `./reference/*.html`: the concept map and the glossary, which come before the first lesson, and other documents for quick reference that the topic lends itself to, such as syntax, algorithms or routines. Write those with the lessons: each one is their compressed essence.
- `./learning-records/0001-<dash-case-name>.md`: what the user has learned, each with the next number. Format: [LEARNING-RECORD-FORMAT.md](./LEARNING-RECORD-FORMAT.md).
- `./assets/*`: reusable **components** shared across lessons.
- `NOTES.md`: how the user wants to be taught, and your working notes. Record each preference that the user expresses, and read them before you design a lesson.

## The Mission

If the user is unclear about the mission, or the `MISSION.md` is not populated, your first job is to question the user on why they want to learn this. Ask the question about self-check of [MISSION-FORMAT.md](./MISSION-FORMAT.md) in the same message.

Missions may change as the user learns. Confirm with the user before changing the mission, then update `MISSION.md` and add a learning record.

## Philosophy

To learn at a deep level, the user needs two things:

- **Knowledge**, captured from high-quality, high-trust resources. Here difficulty is the enemy: it eats the working memory that understanding needs.
- **Skills**, acquired through practice based on the knowledge. Here difficulty is the tool: effortful retrieval makes the knowledge stick.

**Fluency**, the in-the-moment retrieval, can give the user an illusory sense of mastery. The real goal is **understanding**: the user can explain how the parts work together and predict what happens in a new case.

## Knowledge

If the user studies specific material, inspect it first. Use it as the primary source and fill only gaps from elsewhere. For general topics, find trusted sources.

Support each claim with a source from `RESOURCES.md` inspected this session. Cite the relevant file and symbol, section or URL. Recommend the most relevant primary source for each lesson.

## Lessons

The lesson unpacks one concept, in the format of [CONCEPT-FORMAT.md](./CONCEPT-FORMAT.md). Design it around one question, from the user or the one that the concept answers in the topic: the knowledge in the lesson is what answers it. Keep it short, because learners' working memory is very small, and give the user a single tangible win that they can build on. Think Tufte.

After lesson one, if the user does not say what to learn next, teach the most relevant thing for the mission that fits in their **zone of proximal development**: read their `learning-records`, and challenge them 'just enough'.

Remind the user in each lesson to ask you followup questions. If possible, open the lesson file for the user by running a CLI command.

## Assets

Reuse is the default, not the exception. Before authoring a lesson, read `./assets/` and build from the components already there. Do not read `page.js` and `page.css`: [PAGE-BLOCKS.md](./PAGE-BLOCKS.md) describes them. Read it to its end before you write or change the first page of a session, in parts when your tool cuts it. When a lesson needs something new and reusable, write it as a component in `./assets/` and link to it; never inline code a future lesson would duplicate.

## Skills

- Interactive lessons, using quizzes and light in-browser tasks. Add a quiz only when `MISSION.md` says that the user wants self-check, or when the user asks to be tested, and only on a page of its own; the same holds for each task and exercise that tests the user: read [SELF-CHECK-FORMAT.md](./SELF-CHECK-FORMAT.md) first
- A lesson of steps to take, only when the user asks how to do something or how to start

When the user wants self-check, practise recall from memory, space the practice over time, and mix related topics. Give feedback immediately, and ideally automatically.
