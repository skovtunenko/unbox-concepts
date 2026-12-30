# Page Blocks

What `assets/page.js` and `assets/page.css` of this skill give to a page: the skeleton, the feedback and the blocks. Do not read those two files. For the map page, read [MAP-FORMAT.md](./MAP-FORMAT.md) too; for a self-check page, [SELF-CHECK-FORMAT.md](./SELF-CHECK-FORMAT.md).

## Set up and check

1. Copy `assets/page.js` and `assets/page.css` of this skill to `./assets/` of the workspace, one time. Keep course-specific code and styles in separate files.
2. Write `./assets/course.js`, the topic, the groups of concepts and the one list of the pages of the course: `window.TOPIC = "Docker"; window.GROUPS = [["build", "Build"], ["run", "Run"], ["ship", "Delivery"]]; window.COURSE = [["reference/concepts.html", "Concept map"], ["reference/glossary.html", "Glossary"], ["lessons/0001-image.html", "01 · Image"], ["lessons/0001-image-check.html", "Self-check 01"]];`. Put the reference pages before the first lesson, and each self-check page directly after its lesson. The place of a group in `GROUPS` gives its colour: put a new group at the end, and never change the order.
3. Start the page from the skeleton below. What is inside `<main>` is your design.
4. Run `bun <this skill>/scripts/page.mjs <workspace>`, or `node` when there is no Bun. It checks each page, then the map, the glossary and the lessons against each other. With `<page.html>`, it checks one page. Correct each error. Correct each warning, or accept it for a reason that you can give. Correct each warning about a `doc-claim`: give the claim its visual, or make it a list item. The check also lists each relation of a drawing, and each statement with a number or an absolute word, that you did not compare with its source, and it fails until you do: open the cited section for each one, correct the statement, then run the check again with `--compared`. A sentence that you change later comes back.
5. To send one file to a phone or to another person, add `--pack`. It writes `<page>.packed.html` with everything inside.

```html
<!doctype html>
<html lang="en">   <!-- the language of the page; it picks the language of the buttons -->
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Image and Container</title>
<link rel="stylesheet" href="../assets/page.css"><script src="../assets/course.js"></script><script src="../assets/page.js"></script>
</head>
<body>
<header>
  <h1>Image and Container</h1>
  <p class="dek">One sentence: what the reader gets from this page.</p>
</header>
<main>
  <div class="tldr"><p>The whole page in 40 words at most.</p></div>
  <!-- your design: one visual of the whole lesson first -->
</main>
</body>
</html>
```

The buttons are in English and Russian. For another language, write `./assets/labels.js` one time with `window.PAGE_LABELS = { respond: "…", check: "…" }` and load it before `page.js`. To get the names of the labels, run `grep -A1 "^  en: " ./assets/page.js`: it prints the English table.

## What the page does by itself

The page adds the feedback on each element, the button that collects the response, the menu, the address of each section such as `§01.3`, the small map, the key of each drawing, the view on the full screen, the two themes and print. Write none of these yourself. The page needs this from you:

- Keep the left margin of the text free: the feedback button stands there.
- Headings, paragraphs, lists, tables, links, figures, cards, the blocks of this file and the named boxes and arrows of a diagram take feedback. On each other part of your design, write `data-comment="a short name"`. Name an arrow of your drawing with both its ends and the verb that stands on it, `Compose creates a container`: the reader comments on this name, and you compare it with the source.
- Write no number in a heading, no legend under a drawing and no name of a colour in the text.
- Write a plain `<a href>` for a link to another site and for one inside the course.

## The outline: `doc-plan` and `doc-claim`

An outline gives depth on request with no script of yours. Use it for the detail under the open explanation, when a concept splits into parts that open one by one. Each `doc-claim` is one concept inside the black box of the lesson: the reader opens it with one tap. Use a child claim for a part that the reader can study separately. For more depth on the same concept, use a closed `<details>` with the next question in `<summary>`.

```html
<doc-plan>
  <doc-claim id="image" data-group="build">
    <p><b>Image</b> is a read-only template: a file system and the start settings.</p>   <!-- one sentence, 16 words at most, the name first -->
    <dl class="kv"><dt>What it is physically</dt><dd>Layer archives and one JSON file on the disk.</dd></dl>   <!-- a fact that helps to picture the concept -->
    <doc-mock frame="terminal">…</doc-mock>                       <!-- one visual -->
    <ul><li>One fact for each bullet, with a link: <a href="#container">containers</a>.</li></ul>
    <details><summary>Why can two containers share this image?</summary>
      <p>Each container reads the same image layers and writes its changes to a separate layer.</p>
    </details>
    <doc-claim id="image-tag">                                            <!-- depth on request -->
      <p><b>Tag</b> is a label that can point to a different image later.</p>
      <ul><li>…</li></ul>
    </doc-claim>
  </doc-claim>
</doc-plan>
```

- After the sentence: the facts in `<dl class="kv">`, if any, one visual, then the bullets. Use 5 top claims at most and 3 levels at most.
- `data-group` is the id of a group in `GROUPS`. The `id` of such a claim is the `id` of its row in the glossary.
- Put in a top claim what each reader needs. Child claims and `<details>` hold only what some readers need. The page adds the link back to each claim that a link points at.

## Pick the visual by the question

Each block has its text in `<script type="text/plain">…</script>` as the first child. `doc-flow`, `doc-machine`, `doc-seq`, `doc-tree` and `doc-mock` take the title of the drawing in `label="…"`; `doc-code` and `doc-schema` take it in `title="…"`. The `title` of a `doc-mock` stands in the bar of its window. Each block takes `caption="…"`.

| The question | The block |
|---|---|
| What are the parts and how do they connect? | `doc-flow` |
| How does it change in time? What are its states? | `doc-machine` |
| Who calls whom, in what order? | `doc-seq` |
| What is it on the disk? | `doc-tree` |
| What does the code or the config look like? | `doc-code` with `doc-pin` |
| What does the command print? | `doc-mock frame="terminal"` |
| What is the shape of the data? | `doc-schema` |
| How do two things differ? | `doc-contrast`, a `<table>`, or `<div class="cols">` with two `<div class="card">` |
| How much? | an SVG chart that you write, in a `<figure>` with a `<figcaption>` |
| What does one case look like? | `doc-example` with any of these blocks inside |
| What must the reader not forget? | `doc-note` (`tone="rule"` for an invariant), `doc-aside`, `<dl class="kv">` |

### `doc-flow`: a map of parts

```html
<doc-flow label="Docker: what you build and where it is kept" caption="An arrow shows what the command makes or where the image goes." hatch="is lost after docker rm">
<script type="text/plain">
df  = Dockerfile / text file [note @build #dockerfile]
img = Image / layers and settings [@build #image]
ctr = Container / process [@run hatch #container]
reg = Registry / image server [db @ship #registry]
| df | img | ctr |
| .  | reg | .   |
group "Your computer": df img ctr
df => img : docker build
img => ctr : docker run [1:N]
img -> reg : docker push
reg -> img : docker pull
</script>
</doc-flow>
```

- `id = Label / small line [shape @group #target]`. Shapes: `box pill diamond db circle note hex actor`. In place of `@group`, a box with no group can take `amber` or `red` for a trap, `muted` or `ink`. `hatch` points at a box, and `hatch="…"` on the `<doc-flow>` says why. `#target` is the id of a claim on this page, or a path such as `../lessons/0001-name.html#id`. A tap on the node goes there.
- The `| a | b | . |` rows place the nodes like a drawing in text. Use 3 columns at most and 12 nodes at most.
- `group "Name": a b` draws a frame round the boxes. `group "Name" @run: a b` gives it the colour of the group.
- `a -> b : verb`. `-->` is dashed and `=>` is bold: the key says “not always” and “the main path”, or your own meaning from `dash="…"` and `bold="…"` on the `<doc-flow>`. `--` has no arrow head. There and back are two lines. `[1:N]` at the end of a label puts the counts at the two ends of the line. `a -> a : verb` draws a loop: a relation of a concept to itself. Name each relation with a verb.

### `doc-machine`: states that the reader walks through

```html
<doc-machine name="ctr" label="One container: its life in time" caption="Tap a state.">
<script type="text/plain">
machine ctr initial created
state created  # No process yet.
state running  # The process runs.
state exited   # The process ended. Its data stay.
state removed final  # The data are gone.
| created | running |
| removed | exited  |
created -start-> running : start
running -stop->  exited  : stop
exited  -rm->    removed : rm
</script>
</doc-machine>
```

`state id [final]  # one short sentence`. `from -event-> to : label`. Each event name is one word and is different for each arrow out of a state. The check refuses a state that cannot be reached and a dead end that is not `final`. Use 8 states at most. Place the states round a square, as above: when a way back runs beside the way there, one label covers the other, and the check does not see it.

### `doc-seq`: messages in order

```html
<doc-seq label="docker pull: the calls in order" caption="Only the missing layers come down.">
<script type="text/plain">
participants: cli "docker" @run, reg "Registry" @ship, disk "Disk"
cli -> reg : manifest of api:1.4.0?
reg -> cli : list of layers
note over cli: compares with the disk
--- later ---
</script>
</doc-seq>
```

Use 4 participants at most. An arrow carries a call, not a sentence. `dash="an answer"` on the `<doc-seq>` draws each `-->` dashed and puts the meaning in the key.

### `doc-tree`: files on a disk

```html
<doc-tree label="Layers: the files on the host" caption="One layer is stored one time.">
<script type="text/plain">
/var/lib/docker/overlay2/
  4c1f…/diff/     # layer: the base system
  + e93d…/diff/   # layer: your binary
</script>
</doc-tree>
```

Indent to nest. `# note` is one short clause. A line that starts with `+`, `-` or `~` is marked as new, removed or changed.

### `doc-code`: code with pins

```html
<doc-code title="Dockerfile" lang="dockerfile" hl="4">
<script type="text/plain">
FROM golang:1.23
COPY go.mod go.sum ./
RUN go mod download
</script>
  <doc-pin line="3" tone="ok" title="Cache">Runs again only when go.mod changes.</doc-pin>
</doc-code>
```

Use 10 to 25 lines. `doc-pin line="N"` puts a note of one clause under that line; `tone="info|warn|risk|ok"`. `hl="2,4-5"` marks lines. `diff` with lines that start with `+`, `-` or a space shows a change.

### `doc-mock`: what the user sees

```html
<doc-example label="One image on a computer" invented>
<doc-mock frame="terminal" title="docker image ls"><template><span class="dim">$</span> docker image ls
api   1.4.0   <b>3f2a9c1d7e10</b>   <span class="y">24.1MB</span></template></doc-mock>
</doc-example>
```

`frame="terminal|browser|phone|desktop|none"`. The content is real HTML in a `<template>`. Terminal helpers: `<b>`, `.dim .g .r .y .b .m`. A terminal is as wide as its card. For other frames, set `w="…"` to 640 or less and draw the smallest region that makes the point.

### `doc-schema`: a data shape

```html
<doc-schema lang="json" title="image config" caption="The start settings of an image.">
<script type="text/plain">
{ "Cmd": ["/app"], "Env": ["PORT=8080"], "WorkingDir": "/src" }
</script>
</doc-schema>
```

`lang` is required. Show the 5 to 10 members that matter.

### Notes, facts and plain blocks

- `<doc-example label="A Pod with one container" invented>…</doc-example>` holds each example: text, a drawing, code. Leave out `invented` when the example is real, and link its source inside.
- `class="eg"` marks an example value in a general drawing, on a `<text>` or a `<g>` of the SVG, or in a sentence, on a `<span>`.
- `<doc-note tone="info|warn|risk|ok|idea|rule"><strong>Trap</strong> …</doc-note>`. Use `tone="rule"` for an invariant or rule that always holds: it stands as a framed sheet with a section sign.
- `<doc-aside label="Footnote">…</doc-aside>` holds a short footnote, nuance or historical remark without breaking the main flow (`label` is optional).
- `<doc-contrast><div>Wrong mental model.</div><div>What actually happens.</div></doc-contrast>` puts a misconception beside reality in two columns. Default labels are localized (“Do not confuse” / “Actually”); override with `bad="…"` and `good="…"`, or `label="…"` on each child.
- `<dl class="kv"><dt>What it is physically</dt><dd>…</dd><dt>How many a Node can hold</dt><dd>…</dd></dl>` for facts that answer the question of the lesson. Put it directly after the first sentence of the claim. Write each label as a phrase that the reader understands alone. Pick them with “Choose the facts” in [CONCEPT-FORMAT.md](./CONCEPT-FORMAT.md).
- `<span class="pill" data-group="build"></span>` names a group in text. The page fills it.
- `<details><summary>How does it work?</summary>…</details>` also works outside an outline. Nest a second question when it needs the first answer.
- `<figure><p class="mk-label">Title</p><svg viewBox="0 0 640 240">…</svg><figcaption>…</figcaption></figure>` holds a drawing that no block makes. Put `data-group` on each `<a>`, `<g>` or shape that shows a concept: the page colours the shape, so give it no fill and no stroke. These classes give your drawing the look of the blocks, with no style of yours:

  ```html
  <g class="frame"><rect x="8" y="8" width="410" height="120" rx="12"/><text class="name" x="26" y="33">Your computer</text></g>   <!-- data-group colours a frame too -->
  <a href="#image" data-group="build"><rect …/><text class="name" …>Image</text><text …>layers</text></a>
  <g class="box"><rect …/>…</g>                       <!-- a box with no link -->
  <path class="link" d="M144 91H270"/>                <!-- the page adds the arrow head; "link main", "link dash", "link plain" with no head -->
  <text class="verb" x="207" y="80">docker build</text>   <!-- x is the middle of the words; class="count" is for 1 and N -->
  <a class="hatch" data-sign="is lost after docker rm" data-group="run" href="#container">…</a>
  <g data-sign="costs money"><circle cx="392" cy="63" r="9" fill="var(--red)"/><text x="392" y="67" text-anchor="middle" fill="var(--on-fill)">$</text></g>   <!-- a sign of your own on the corner of a box -->
  ```

- `data-sign="what it means"` on an element of your drawing puts a small copy of it in the key, with the meaning. Write it on one element for each sign, on the `<g>` when the sign has several shapes. On a dashed or a bold line it replaces the meaning that the page gives.
- For the colours of your own drawings and styles, use the CSS variables of the page: `--ink`, `--ink-2`, `--ink-3` for text; `--paper`, `--card`, `--panel`, `--sunk` for grounds; `--line`, `--line-2` for borders; `--amber` and `--red` for a trap, each with a soft ground such as `--amber-soft`; `--tone`, `--tone-soft` and `--tone-ink` inside an element with `data-group`, for its line, ground and text; `--on-fill` for text on a filled tone; `--code-bg`, `--code-ink` and `--syn-keyword`, `--syn-string`, `--syn-number`, `--syn-function`, `--syn-type`, `--syn-comment` for code that you draw; the fonts `--sans`, `--serif`, `--mono`. Write a colour of your own for both themes: `light-dark(#fff3c4, #4a4220)`.
- For the font sizes of your own drawings and styles, use the sizes of the page: `--fs-draw` (12 px) for text inside a drawing; `--fs-micro` (12 px) for a counter or a badge; `--fs-small` (14 px) for a caption or a hint; `--fs-body` (16 px) for text; `--fs-title` (16 px) with `--fw-title` for a title or a label. A title or a label is never smaller than the text that it names. The weights are `--fw-text`, `--fw-strong`, `--fw-title`.

## The glossary page

`reference/glossary.html` has one `<table>` for each group of concepts, with an empty `<h2 data-group="build"></h2>` above it: the page writes the name.

- The first columns are the name, `What it is` and `What it is physically`, in the language of the page. Leave out the last one only for a group whose concepts exist nowhere, such as goals or rules.
- A group can add two columns at most that compare its concepts on a question of the topic, such as `What survives a restart`: mark each one with `<th data-own>`. Put a fact that only one concept has in its row, under the definition, as `<dl class="kv">`.
- Each header and each label is a phrase that the reader understands alone: on a phone it stands without the table.
- Fill each cell: when a concept has no answer, or the source does not give it, write a dash and the reason.
- Give each row an `id`: a lesson links to the term. When the concept is a box on the map, put `<a href="concepts.html#pod">on the map</a>` after its name, in the language of the page.

## The end of the newest lesson

The course has one table of the concepts that no lesson has opened, with the choice of the next box under it. A new lesson takes both over, and the lesson before gets a link to the new one in their place.

```html
<table data-not-covered>   <!-- the first column links to each concept -->
  <thead><tr><th>Part</th><th>The question that it answers</th></tr></thead>
  <tbody><tr><td><a href="../reference/glossary.html#volume">Volume</a></td><td>Where do the data stay?</td></tr></tbody>
</table>
```

Give each row one radio option. Use the first link’s fragment without `#` as its value. Name the whole row, including a group of concepts. Mark the recommended topic `checked` so no change is a full answer. End with a free topic. This is a preference, so omit `test`.

```html
<doc-ask id="next" role="radiogroup" aria-labelledby="next-q"><p id="next-q">What would you like to explore next?</p>
  <div class="opts-row">
    <label><input type="radio" name="next" value="volume" checked> Volume</label>
  </div>
  <label><input type="radio" name="next" value="own"> My own subject</label>
  <textarea name="next.own" rows="1" aria-label="My own subject" placeholder="For example: how to read the logs of a container"></textarea>
</doc-ask>
```
