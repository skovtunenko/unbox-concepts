# Page Blocks

What each page of a course needs. Read this file to its end, in parts when your tool cuts it. Do not read `page.js` and `page.css`.

## Set up

1. Copy `assets/page.js` and `assets/page.css` of this skill to `./assets/` of the workspace, one time. Keep code and styles of your own in separate files.
2. Write `./assets/course.js`, with the reference pages before the first lesson and each self-check page directly after its lesson. The place of a group gives its colour: put a new group at the end, and never change the order.

   ```js
   window.TOPIC = "Docker"; window.GROUPS = [["build", "Build"], ["run", "Run"], ["ship", "Delivery"]]; window.COURSE = [["reference/concepts.html", "Concept map"], ["reference/glossary.html", "Glossary"], ["lessons/0001-image.html", "01 · Image"], ["lessons/0001-image-check.html", "Self-check 01"]];
   ```

3. Start each page from this skeleton. What is inside `<main>` is your design.

   ```html
   <!doctype html>
   <html lang="en">   <!-- the language of the page; add dir="rtl" for one that reads from right to left -->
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
     <!-- your design: one visual of the whole page first, except on a self-check page -->
   </main>
   </body>
   </html>
   ```

The page itself adds the feedback and the button that collects it, the menu, the numbers of the sections, the small map, the key of each drawing, the full screen, the themes and print: write none of these, no number in a heading, no legend under a drawing and no name of a colour in the text. The page needs this from you:

- Keep the left margin of the text free: the feedback button stands there.
- Headings, paragraphs, lists, tables, links, figures, cards, `doc-` blocks and the named boxes and arrows of a diagram take feedback. On each other part of your design, write `data-comment="a short name"`. Name an arrow of your drawing with both its ends and its verb: `Compose creates a container`.
- Give each `<h2>`, `<figure>`, `<table>`, `doc-flow`, `doc-seq`, `doc-machine`, `doc-calls`, `doc-example` and `doc-code` an `id` that names its meaning, such as `image-layers`, and not its number. No two elements of a page have the same one. Keep the `id` when you correct the block: a remark of the reader finds its place by it. A paragraph, a list item and a link need none.
- Write each link as a plain `<a href>`.

Write the whole course in the language that the user asks for, titles, labels and captions included, and set `lang`. The buttons and the menu are in English by default, and in Russian with `lang="ru"`. When the user asks for them in another language, write `./assets/labels.js` one time with `window.PAGE_LABELS = { respond: "…", check: "…" }` and load it before `page.js`. `grep "^  en: " ./assets/page.js` prints the names of the labels with their English text. Keep each `{…}`. `blocks` has a form for `one`, `few` and the other numbers: if your language needs more, write one form that fits all.

## Show

- **You choose the form.** Teach visually, from general to specific. For each concept, choose the structure and the visual that show it best: your own layout, drawings in SVG, small interactions. There is no fixed list of sections or diagram types. The blocks are tools, not a frame: set their place, not their look.
- **No idle elements.** Think Tufte. Say each thing one time. Leave out a count, a number or a label that repeats what the page shows, such as "4 concepts" above a table of four rows. Box, open and closed are words of these files: on a page, write the name of the part.
- **Links.** The map says where a concept stands, the glossary says what it is, and the lesson shows how it works. Link the three both ways, make each mention of another concept a link to it, and give the way back.
- **The physical form.** Say it where it helps the reader to picture the concept or to compare it: name the thing and where it exists, such as a process on a machine or a record in a database. For a property, show the action or state where you can observe it.
- **An example follows the rule.** State the general point first: each definition and each overview holds with the example removed. Use a real example from the material, its primary source or the learner, and link its source inside. Invent one only when there is no real one, and state each assumption (who, how many, for each what) before the number or the step that uses it. When a step or a field needs an idea that the mission, the learning records and earlier explanations do not hold, explain it first or beside it, simplify the example or save it for later.
  - `<doc-example id="pod-with-one-container" label="A Pod with one container" invented>…</doc-example>` holds each example: text, a drawing, code. Leave out `invented` when it is real.
  - `class="eg"` marks an example value in a general drawing, on a `<text>` or a `<g>`, or in a sentence, on a `<span>`. A box of a general `doc-flow` names the kind of thing ("the data folder"), not an example value.
- **True to the source.** A summary, a caption, a label in a drawing, a definition and an answer key are claims too: when the source gives an exception, keep it or write "by default". Name the condition of a requirement that holds only for some systems, such as those that use an optional specification. When you correct a statement, correct it in each drawing, card, caption and term that repeats it.

## The drawings

- **Draw the mechanism.** The operation that causes a change stands on its arrow, a node has the name that the reader types or sees in the system, and the parts that two things share are aligned, so that the difference shows.
- **One point of view.** Draw what a file says, what runs, who does what, or what happens in time. The title says what the drawing shows and from which point of view: `Pod manifest: which program reads which field`. The caption says what to notice. When a drawing holds two kinds of thing, such as a file and a running program, let the reader tell them apart, by the words in the box, a frame with the kind in its name, or another sign.
- **Signs of relations.** Use them on each page, and check the direction and each count against a source.
  - A acts on B: a line with one arrow head, from the one that acts. When the arrows show something else, such as where the data go, keep that one meaning in the whole drawing and say it in the caption. There and back: two lines, each with its own verb. Two heads on one line only when the lesson teaches a notation that has it. No direction, such as two parts that share a network: a line with no head.
  - How many: a small count at each end of the line, beside the box that it counts: `1`, `0..1`, `N` for any number. Write `1` and `1` too: a line with no count says nothing about how many. A command, such as push, needs none.
  - A is a part of B: the box of A inside the frame of B, not a line. More than one A in B: say how many beside its name. When A outlives B, say so in the label or the caption. A frame that groups by a kind or a state says which in its name, and a box of that kind outside it says so too. Such a frame never turns a nesting around: inside a Pod, its Node is a word, not a box.
  - All else is the verb on the line: is a kind of, creates, reads, replaces. Each line has one. Use no sign that the user must learn first, such as the diamonds of UML or a crow's foot.
- **Colour and signs.** Name the groups of concepts before you draw the map, as many as the topic has. Give each concept its group and no colour: the page does the rest, and a box with no group stays white. Amber and red are for traps and failures. The other means are yours, and all are equal: a frame, its thickness, a fill, a hatch or another pattern, a highlight, a dashed or a bold line, a badge on the corner of a box for a risk, a number for a step. Be inventive. Two conditions hold: the key explains each sign, through `data-sign` or the name on a frame, and a sign has one meaning and one look in the whole course, the messages of a `doc-seq` apart. The page already uses two signs: a double frame opens a map, and a dashed outline marks an example value.

### `doc-flow`: a map of parts

```html
<doc-flow id="build-and-store" label="Docker: what you build and where it is kept" caption="An arrow shows what the command makes or where the image goes." hatch="is lost after docker rm">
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

- `id = Label / small line [shape @group #target]`. Shapes: `box pill diamond db circle note hex actor`. A box with no group can take `amber`, `red`, `muted` or `ink`. `hatch` points at a box, and `hatch="…"` on the `<doc-flow>` says why. `#target` is an id on this page, or a path such as `../lessons/0001-name.html#id`.
- The `| a | b | . |` rows place the nodes: 3 columns at most, 12 nodes at most. `group "Name" @run: a b` draws a frame round the boxes, in the colour of the group when it has one.
- `a -> b : verb`. `-->` is dashed and `=>` is bold: the key says “not always” and “the main path”, or your own meaning from `dash="…"` and `bold="…"` on the `<doc-flow>`. An amber or a red box is “a trap” in the key: for a failure, write `red="the request fails"`. `--` has no arrow head. `[1:N]` at the end of a label puts the counts at the two ends of the line. `a -> a : verb` draws a loop.

### Your own drawing

`<figure id="what-it-shows"><p class="mk-label">Title</p><svg viewBox="0 0 640 240">…</svg><figcaption>…</figcaption></figure>` holds a drawing or a chart that no block makes. Put `data-group` on each `<a>`, `<g>` or shape that shows a concept: the page colours the shape, so give it no fill and no stroke. These classes give the look of the blocks:

```html
<g class="frame"><rect x="8" y="8" width="410" height="120" rx="12"/><text class="name" x="26" y="33">Your computer</text></g>   <!-- data-group colours a frame too -->
<a href="#image" data-group="build"><rect …/><text class="name" …>Image</text><text …>layers</text></a>
<g class="box"><rect …/>…</g>   <!-- a box with no link -->
<path class="link" d="M144 91H270" data-comment="docker build makes an image"/>   <!-- the page adds the arrow head; "link main", "link dash", "link plain" with no head -->
<text class="verb" x="207" y="80">docker build</text>   <!-- x is the middle of the words; class="count" is for 1 and N -->
<a class="hatch" data-sign="is lost after docker rm" data-group="run" href="#container">…</a>
<g data-sign="costs money"><circle cx="392" cy="63" r="9" fill="var(--ink)"/><text x="392" y="67" text-anchor="middle" fill="var(--on-fill)">$</text></g>   <!-- a sign of your own on the corner of a box -->
```

- `data-sign="what it means"` puts a small copy of the element in the key. Write it on one element for each sign, on the `<g>` when the sign has several shapes. On a dashed or a bold line it replaces the meaning that the page gives.
- Colours are variables of the page: `--ink`, `--ink-2`, `--ink-3` for text; `--paper`, `--card`, `--panel`, `--sunk` for grounds; `--line`, `--line-2` for borders; `--amber`, `--red` and their soft grounds `--amber-soft`, `--red-soft` for a trap; `--tone`, `--tone-soft`, `--tone-ink` for the line, ground and text inside an element with `data-group`; `--on-fill` for text on a filled tone; `--code-bg`, `--code-ink` and `--syn-keyword`, `-string`, `-number`, `-function`, `-type`, `-comment` for code. Write a colour of your own for both themes: `light-dark(#fff3c4, #4a4220)`.
- Sizes: `--fs-draw` (12 px) inside a drawing, `--fs-micro` (12 px) for a badge, `--fs-small` (14 px) for a caption, `--fs-body` (16 px) for text, `--fs-title` (16 px) for a title or a label, which is never smaller than the text that it names. Weights: `--fw-text`, `--fw-strong`, `--fw-title`. Fonts: `--sans`, `--serif`, `--mono`.

## The words

- **Plain words.** In English, write all prose in ASD-STE100 Simplified Technical English: approved words, one meaning for each; one topic and 25 words at most in a sentence, 20 in an instruction; active voice; simple tenses; an instruction is a command, with the condition first; `must` for a rule and `can` for what is possible; noun groups of 3 words at most; no idioms, metaphors or contractions. In each other language, write with the same rules and the common short words of that language, labels included.
- **Names.** One thing has one name on all pages. The names and verbs of the topic are permitted. A label, an object or a setting that the reader finds or types in the product keeps the name that the product shows, in each language and inside a sentence, also when the language has a word for it: Deployment type, not a translation of it. Translate another term only when the language of the user has an established word for it, as many have for a branch or a commit of Git. Code and quotes stay as they are.

## Check

1. Run `bun <this skill>/scripts/page.mjs <workspace>`, or `node` when there is no Bun. With `<page.html>`, it checks one page. Correct each error. Correct each warning, or give a reason to accept it.
2. When the pages are written and before you show them, make a separate pass over them, the map and the glossary too. The check lists the relations, the right answers and the statements to compare, and fails until you do. It knows the absolute words of English, Russian and Ukrainian: in another language, find them yourself. Open the cited section again for each one, and for each claim that the list omits, and find the sentence that says it. Without such a sentence, take the word out. Then run the check with `--compared`. A listed sentence that you change later comes back; compare any other yourself.
3. Look at each drawing: no words lie over other words or a border, and no line goes through words or through a box that it does not join. For phones, inspect the delivered view with cards open: padding, wrapping and button overlap.

To send one file to a phone or to another person, add `--pack` with the page: it writes `<page>.packed.html` with everything inside.
