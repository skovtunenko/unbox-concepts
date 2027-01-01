# Concept Format

How a lesson opens one concept, and the blocks for it. The rules of [PAGE-BLOCKS.md](./PAGE-BLOCKS.md) hold here too.

## The lesson

- **A lesson opens one black box.** Name the lesson after one concept on a map, or after a part of it that has no map of its own. The topic itself is not a lesson: the map shows it. Each lesson, lesson one too, is one level below the maps: it shows what is inside the box and how that works. Each other box that the lesson names is a link, not an opened concept: the check does not see this, so compare it yourself. Only when the user asks how to do something or how to start, write a lesson of steps: it opens no box and uses concepts that the course already explained.
- **Which box.** The one that the user chose, in the chat, on the page or in a response. Else, for lesson one, the concept that the most relations of the map rest on; later, the one that serves the mission most and is just beyond what the learning records show. Unless the user chooses otherwise, teach each concept before the concepts that depend on it.
- **The first screen.** Start with the one question that the lesson answers, from the user or from the place of the concept in the topic. In the first sentence that explains the concept, link its name to the `id` of its box on the map: `A <a href="../reference/concepts.html#pod">Pod</a> groups one or more containers on one machine.` Write no separate line about the place on the map. When a real example plays the parts of the map, give each one both names: "Google, the authorization server". Then show the parts and relations of the box in one visual, with each concept that the lesson opens. Here a concept can stand as one box; its other views get their own drawing in its part. Strike each box and each relation that a map already shows: what is left must still answer the question. A second copy of the map fails, and so does the map with one part highlighted. For a complex problem, show what each part receives, does and passes on.
- **Depth on request.** The answer to the question stands open: under the first visual, explain in plain words how the thing works, so that the reader understands it before the first tap. For purpose, connect the problem to what solves it. A name and a list of facts alone fail. Only the detail is closed: the user opens one concept at a time, and each makes sense with its deeper levels closed. Label a fold with the question that remains. Each deeper layer adds a mechanism, a reason or a limit. Stop when the question is answered. The whole lesson has 600 words at most: the open text and the first level of each concept, without the folds and the deeper levels.
- **Each concept.** Start with one sentence that says what it does in the system: its role and the parts that it works with. Then give the facts that it needs, if any, and its own visual when a picture shows it better than text. Diagrams can link concepts across cards. Write explanations as bullets and sub-bullets, one fact per bullet.
- **From the known.** Tie each new concept to one the user already knows, from the mission and the learning records, and name that one in the open text. Keep familiar ground short. Explain the differences and where a familiar comparison fails.
- **Choose the facts.** Take only what adds to the answer:
  - Meaning: what it is, the problem it solves, what you would do without it, why it works this way.
  - Place: what contains it, links and counts at each end, dependencies, where its responsibility ends.
  - Operation: parts, mechanism, life cycle, states, who manages it, inputs and outputs, what the learner controls.
  - Use: cost, limits, growth under load, defaults, what you can undo, where to see it.
  - Comparison: familiar equivalents, differences, alternatives, trade-offs, common mistakes and good practice.
  - Fit: when to use it or avoid it, consequences of a poor choice. Name a decision only if the learner has one to make.
- **The end.** Remind the user to ask you followup questions. In the newest lesson, add "What comes next" below.

## The outline: `doc-plan` and `doc-claim`

Use it for the detail under the open explanation, when a concept splits into parts that open one by one. Each `doc-claim` is one concept inside the black box. A child claim is a part that the reader can study separately. For more depth on the same concept, use a closed `<details>` with the next question in `<summary>`; it also works outside an outline.

```html
<doc-plan>
  <doc-claim id="image" data-group="build">
    <p><b>Image</b> is a read-only template: a file system and the start settings.</p>   <!-- one sentence, 16 words at most, the name first -->
    <dl class="kv"><dt>What it is physically</dt><dd>Layer archives and one JSON file on the disk.</dd></dl>   <!-- facts, if any -->
    <doc-example id="image-example" label="…" invented><doc-mock …>…</doc-mock></doc-example>   <!-- one visual -->
    <ul><li>One fact for each bullet, with a link: <a href="#container">containers</a>.</li></ul>
    <details><summary>Why can two containers share this image?</summary>
      <p>Each container reads the same image layers and writes its changes to a separate layer.</p>
    </details>
    <doc-claim id="image-tag">   <!-- depth on request -->
      <p><b>Tag</b> is a label that can point to a different image later.</p>
      <ul><li>…</li></ul>
    </doc-claim>
  </doc-claim>
</doc-plan>
```

- Use 5 top claims at most and 3 levels at most. A top claim holds what each reader needs; child claims and `<details>` hold only what some readers need.
- `data-group` is the id of a group in `GROUPS`. The `id` of such a claim is the `id` of its row in the glossary. The page adds the link back to each claim that a link points at.

## Pick the visual by the question

| The question | The block |
|---|---|
| What are the parts and how do they connect? | `doc-flow` or your own SVG, both in [PAGE-BLOCKS.md](./PAGE-BLOCKS.md) |
| How does it change in time? What are its states? | `doc-machine` |
| Who calls whom, in what order? | `doc-seq` |
| What is it on the disk? | `doc-tree` |
| What does the code or the config look like? | `doc-code` with `doc-pin` |
| What does the command print, what does the user see? | `doc-mock` |
| What is the shape of the data? | `doc-schema` |
| How do two things differ? | `doc-contrast`, a `<table>`, or `<div class="cols">` with two `<div class="card">` |
| How much? | an SVG chart that you write |
| What does one case look like? | `doc-example` with any of these blocks inside |
| What must the reader not forget? | `doc-note`, `doc-aside`, `<dl class="kv">` |

Each block takes `caption="…"`, and the title of the drawing in `label="…"`; `doc-code` and `doc-schema` take it in `title="…"`. The `title` of a `doc-mock` stands in the bar of its window. The text of a block is its first child, `<script type="text/plain">`; a `doc-mock` holds real HTML in a `<template>`.

```html
<doc-machine id="container-life" name="ctr" label="One container: its life in time" caption="Tap a state.">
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

Each event name is one word and is different for each arrow out of a state. Use 8 states at most. Place the states round a square, as above: when a way back runs beside the way there, one label covers the other, and the check does not see it.

When one step shows in several views, such as a state, the command that causes it and the part that it changes, link them: a tap on a state then lights its place in each block. Write the links of a state before its `#`:

```text
state running seq 2 code run.sh:2 node proc  # The process runs.
```

- `seq 2` is the second message of the `doc-seq`, `code run.sh:2` is line 2 of the `doc-code` with `title="run.sh"`, and `node proc` is the box `proc` of a `doc-flow`. Use only the links that explain the step.
- Link one machine and one `doc-seq` on a page. Put the linked blocks directly under the machine, and say in its `caption` what lights up.
- Each link is a claim: the source says that this line, call or part belongs to this state.

```html
<doc-seq id="docker-pull" label="docker pull: the calls in order" caption="Only the missing layers come down.">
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

```html
<doc-code id="dockerfile-steps" title="Dockerfile" lang="dockerfile" hl="3">
<script type="text/plain">
FROM golang:1.23
COPY go.mod go.sum ./
RUN go mod download
</script>
  <doc-pin line="3" tone="ok" title="Cache">Runs again only when this line or something above it changes.</doc-pin>
</doc-code>
```

Show the shortest extract that makes the point. `doc-pin line="N"` puts a note of one clause under that line; `tone="info|warn|risk|ok"`. `hl="2,4-5"` marks lines. `diff` with lines that start with `+`, `-` or a space shows a change.

```html
<doc-example id="one-image" label="One image on a computer" invented>
<doc-mock frame="terminal" label="The images on this computer" title="docker image ls"><template><span class="dim">$</span> docker image ls
api   1.4.0   <b>3f2a9c1d7e10</b>   <span class="y">24.1MB</span></template></doc-mock>
</doc-example>
```

`frame="terminal|browser|phone|desktop|none"`. Terminal helpers: `<b>`, `.dim .g .r .y .b .m`. A terminal is as wide as its card. For other frames, set `w="…"` to 640 or less and draw the smallest region that makes the point.

- `<doc-schema lang="json" title="image config">` holds a data shape, with its text in a `<script>` as in `doc-code`. `lang` is required. Show only the members that explain the data.
- `<doc-note tone="info|warn|risk|ok|idea|rule"><strong>Trap</strong> …</doc-note>`. `tone="rule"` is for an invariant or a rule that always holds.
- `<doc-aside label="Footnote">…</doc-aside>` holds a footnote, a nuance or a historical remark (`label` is optional).
- `<doc-contrast><div>Wrong mental model.</div><div>What actually happens.</div></doc-contrast>` puts a misconception beside reality. The labels are “Do not confuse” and “Actually”, or your own from `bad="…"` and `good="…"`.
- `<dl class="kv"><dt>How many a Node can hold</dt><dd>…</dd></dl>` holds facts, directly after the first sentence of the claim. Each label is a phrase that the reader understands alone.
- `<span class="pill" data-group="build"></span>` names a group in text. The page fills it.

## What comes next

The newest lesson ends with each concept of the maps that no lesson has opened and that the user does not know yet, with the question that it answers, under a plain heading such as "Not covered yet". A part with a map of its own is one row, with a link to each of its concepts. A new lesson takes the table and the choice under it over, and the lesson before gets a link to the new one in their place.

```html
<table id="not-covered" data-not-covered>   <!-- the first column links to each concept -->
  <thead><tr><th>Part</th><th>The question that it answers</th></tr></thead>
  <tbody><tr><td><a href="../reference/glossary.html#volume">Volume</a></td><td>Where do the data stay?</td></tr></tbody>
</table>
<doc-ask id="next" role="radiogroup" aria-labelledby="next-q"><p id="next-q">What would you like to explore next?</p>
  <div class="opts-row">
    <label><input type="radio" name="next" value="volume" checked> Volume</label>   <!-- one option for each row; the value is the fragment of its first link -->
  </div>
  <label><input type="radio" name="next" value="own"> My own subject</label>
  <textarea name="next.own" rows="1" aria-label="My own subject" placeholder="For example: how to read the logs of a container"></textarea>
</doc-ask>
```

An option names the whole row, including a group of concepts. Mark the recommended topic `checked`, so that no change is a full answer. It is a preference: omit `test`.
