# Map Format

`./reference/concepts.html` holds the concept map, with the purpose of the topic, the map and a short answer to each question that the user asked. The map is one drawing of the whole topic on one screen, as the contents of a large reference book that also show how the chapters relate: its parts, its boundary (what holds it, and what it depends on outside), and each relation as a line with a verb (contains, calls, bills). The colours, the signs and the words follow [CONCEPT-FORMAT.md](./CONCEPT-FORMAT.md).

## Draw it

1. Read the overview of the whole topic in the primary source, and the contents of a source that covers all of it, such as its reference documentation, a handbook or the list of its specifications. Record them in `RESOURCES.md` and list each large area that they name.
2. Take the top level of the map from that list, and add each part that a question of the user names. The request does not narrow the map: a case that the user names, such as the sign-in with Google for OAuth, is one example, and it stands on the map of the part that it uses. When one structure does not show the topic, draw a second one beside it, in the same figure.
3. Draw it in a `doc-flow`, or in SVG when `doc-flow` is too small. The limits of each map: 870 by 520 with text of `--fs-draw`, 12 boxes with a link, boxes of other maps included, and a caption of 240 letters.
4. When the parts do not fit, zoom as the C4 model does, for any topic, software or not: each large part is one box that names the concepts in it, and under the whole map, on the same page, stands a map of each such part. Each of these maps answers one question, which its title states, and shows where its lines go outside the part. The maps go down to the concepts that a lesson can open: the user sees how deep the topic is and chooses where to go.
5. Under the whole map, answer each question that the user asked, and add none of your own: one to three lines, with the source and a link to the concept or its lesson. Give the gist: the lesson gives the depth. When no source answers a question, say what is missing. A button for each question can keep its part of the map bright.
6. Do the tests below.
7. In the chat, show the purpose and the whole map before lesson one, as a picture when the chat can show one and otherwise as text that names each relation, so that the user sees the whole without a tap or a link, ask which part to open first, and suggest one. Then stop and wait: write lesson one only after the user has seen this map and agreed to go on. When the user corrects the map, change it and show it again.

## Test it

- The whole: each large area of your list stands on a map, or a line under the whole map says why it does not. With each invented name, actor and task removed, and the case of the user too, the whole map still shows each top-level part of the source and how the parts relate. A part that only the answer to one question needs can stand in that answer under the map. A list of rows fails, and so does the diagram of one example. Each box has a relation or stands in a frame: a question or a piece of advice is text under the map, not a box.
- The truth: each line states what a sentence of the source states. A line that holds in one configuration only names that configuration; draw the default.
- The mission: when a question asks for a property of the parts, such as what is billed, each part that has the property shows it.
- The boundary: each level that holds the parts and that a question of the mission touches, such as the account that gets the bill, is a frame on the map, and each level between this frame and the parts is a frame too or is named on one. A frame that is a concept is a box too: give it the `id` of its row of the glossary.
- The level: the inside of a concept is not on a map. A lesson can open each concept and show something that no map shows.
- The levels agree: take each line that leaves the map of a part, and find it on the whole map, between the two parts, with a verb that is true for the whole part. When no verb, count or condition is true for the whole part, name on the line the concept that acts, or draw one line for each relation. The box of a part stands in a frame of the whole map only with the concepts that are in that frame. Take the count of a part from the source: do not add up the counts of its concepts.

## When it changes

The content of the map changes for one reason: the top level of the topic changed. Examples are a box that the user removed from the topic, a box that splits in two, two boxes that are one thing, and a relation that the user corrected. A new lesson adds only its link. The form changes when the user asks.

## The markup

Each map is a `<figure>` with an SVG, or a `doc-flow`. The first one is the whole map.

```html
<figure>                                                        <!-- the whole map -->
  <p class="mk-label">The cluster at work: which parts it has and how they act on each other</p>
  <svg viewBox="0 0 870 520">…
    <a href="#map-network" data-group="net" data-comment="Network">…</a>   <!-- a part: its name, and "Service, Ingress, DNS" as the small line -->
    <a href="../lessons/0001-pod.html" data-group="run" id="pod">…</a>     <!-- a concept that stands on the whole map -->
  </svg><figcaption>…</figcaption>
</figure>
<h2>Network</h2>
<figure id="map-network">                                       <!-- the map of the part -->
  <p class="mk-label">Network: how a request reaches a Pod</p>
  <svg viewBox="0 0 700 360">…
    <a href="glossary.html#service" data-group="net">…</a>      <!-- a concept of this part: this is its home -->
    <a href="#pod" data-group="run">…</a>                       <!-- a concept of another map, where a line goes -->
  </svg><figcaption>…</figcaption>
</figure>
```

- A concept has its home on one map: there its box links to its row of the glossary, or to its lesson when it has one. On another map, the same concept links to its home, `href="#id"`, with its own group.
- Give each box whose link has no `#` the `id` of its row of the glossary.
- Give a part a map only when it is the home of three concepts or more. Else, put its concepts on the whole map.
- A thing outside the topic, such as a client or a registry, stands on the map of the part that uses it. It stands on the whole map only when the boundary of the topic needs it.
- The page draws the double frame of a box that opens a map, and the way back to the whole map.
