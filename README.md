# Unbox Concepts

<a href="https://skovtunenko.github.io/unbox-concepts/"><img src="https://skovtunenko.github.io/unbox-concepts/assets/logo.svg" alt="" width="72" height="72" align="left"></a>

**Website: [skovtunenko.github.io/unbox-concepts](https://skovtunenko.github.io/unbox-concepts/)**<br>
A guide that the skill made about itself, and
[the first lessons of a Kubernetes course](https://skovtunenko.github.io/unbox-concepts/examples/kubernetes/reference/concepts.html).

<br clear="left">

[![check](https://github.com/skovtunenko/unbox-concepts/actions/workflows/check.yml/badge.svg?event=pull_request)](https://github.com/skovtunenko/unbox-concepts/actions/workflows/check.yml?query=event%3Apull_request)
[![release](https://img.shields.io/github/v/release/skovtunenko/unbox-concepts?sort=date)](https://github.com/skovtunenko/unbox-concepts/releases/latest)
[![runtime](https://img.shields.io/badge/runtime-Bun%20or%20Node.js-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![license](https://img.shields.io/github/license/skovtunenko/unbox-concepts)](https://github.com/skovtunenko/unbox-concepts/blob/main/LICENSE)
[![skillflow](https://img.shields.io/endpoint?url=https%3A%2F%2Fskovtunenko.github.io%2Funbox-concepts%2Fflow%2Fbadge.json)](https://skovtunenko.github.io/unbox-concepts/flow/)

Unbox Concepts is an agent skill that teaches you an unfamiliar topic: a
technology, a codebase, or a subject with no code. Your agent draws a map of
the whole topic, then opens one part at a time in a short lesson with drawings.

## How a course goes

1. Say "use unbox concepts to learn Kubernetes", or name your own topic, a
   link, or a folder with code.
2. The agent asks why you want to learn it, what you know already, and whether
   you want self-check pages. It writes no file before you answer.
3. You get a map of the topic and a glossary, then choose which part to open.
4. Each lesson opens one part. Mark any place on a page, choose an action such as
   "Go deeper" or "Explain again", copy the response, and paste it into the chat.
   The agent corrects the page or answers in the next lesson.
5. The course stays in a folder on your disk, so the next session continues where
   you stopped.

The pages are HTML files that open in a browser with no server.

## Check what matters

An AI agent writes each course, and it can be wrong. The skill tells the agent
to read the sources and to link them on the page, and a script checks the links
and the structure of the pages. No script can check that a statement is true.
Before you rely on a fact at work, open its source.

## Install

Run the block for your tool: [skills CLI](https://skills.sh/),
[kasetto](https://kasetto.dev/), or the plugin for
[Claude Code](https://code.claude.com/docs/en/discover-plugins) or
[Codex](https://developers.openai.com/codex/plugins). The agent checks the pages
with Bun or Node.js.

```bash
# skills CLI (skills.sh): installs into the current project
npx skills add skovtunenko/unbox-concepts

# kasetto: kasetto.yaml names your agent, claude-code or codex; --project, because the default scope is global
test -f kasetto.yaml || echo "agent: claude-code" > kasetto.yaml
kst add https://github.com/skovtunenko/unbox-concepts --skill unbox-concepts --project

# Claude Code plugin: this repository is its own marketplace
claude plugin marketplace add skovtunenko/unbox-concepts
claude plugin install unbox-concepts@unbox-concepts

# Codex plugin: the repository is its marketplace too
codex plugin marketplace add skovtunenko/unbox-concepts
codex plugin add unbox-concepts@unbox-concepts
```

To update the plugin:

```bash
# Claude Code: refresh the marketplace, then update the plugin
claude plugin marketplace update unbox-concepts
claude plugin update unbox-concepts@unbox-concepts

# Codex
codex plugin marketplace upgrade unbox-concepts
```

A new or updated plugin loads in the agent's next session.

By hand: copy `skills/unbox-concepts` into the skills folder of your agent.

## Files of a course

| File | What it holds |
| --- | --- |
| `MISSION.md` | why you learn the topic, and your questions |
| `RESOURCES.md` | the sources that the agent read |
| `NOTES.md` | how you want to be taught |
| `reference/` | the map and the glossary |
| `lessons/` | the lessons, and a self-check page beside each one if you want them |
| `learning-records/` | what you have learned |
| `assets/` | the script and the styles of the pages |

## Repository layout

```text
skills/unbox-concepts/   the skill: SKILL.md, the format files, scripts, assets
skills/                  the plugin: the skill, and a plugin manifest for Claude Code and for Codex
build/unbox-concepts/    the parts of page.js and page.css, tests, the example course, and the workflow as a SkillFlow file
site/                    the website: the guide, and the script that builds it
.claude-plugin/          plugin marketplace for Claude Code
.agents/plugins/         plugin marketplace for Codex
```

This repository receives releases from a private source repository, and each
release replaces every file. Send a change as an issue or a pull request, and
the maintainer applies it in the source. A release has a calendar version,
`vYYYY.MDD.N`, equal to the version of the skill. `v2027.105.2` is the second
version of January 5, 2027.

## Development

With [mise](https://mise.jdx.dev/), which installs Node.js 24:

```bash
mise run check   # compare the plugin versions and run the tests
mise run site    # build the website into _site/
```

The browser tests need Chrome. Without Chrome they are skipped, except in
CI or with `BROWSER_TESTS=required`.

## Credits and licenses

The skill has the
[MIT license](https://github.com/skovtunenko/unbox-concepts/blob/main/LICENSE).
It is built on two works of other people, and their licenses are in
[`licenses/`](https://github.com/skovtunenko/unbox-concepts/tree/main/licenses):

- [teach](https://github.com/mattpocock/skills/tree/main/skills/productivity/teach)
  by Matt Pocock (MIT): the teaching method and the course files.
- [html-plan](https://github.com/anthropics/claude-plugins-community/tree/main/html-plan)
  by Thariq Shihipar, from the plugin repository of
  Anthropic (MIT): the script and the styles of the pages, changed here.
