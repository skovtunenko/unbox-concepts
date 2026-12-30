# Self-check Format

When `MISSION.md` says yes under `## Self-check`, write a self-check page with each lesson. Its name is the name of the lesson with the ending `-check.html`, and the two pages link to each other. When the user asks for one test, write the page for that lesson and leave the record as it is.

## The questions

- For each question, a free answer included, write the explanation of the answer first. The explanation of a free answer goes into `NOTES.md`, not on the page. Each reason in it already stands as a statement in a shown lesson: link to it. When a reason is new, add it to the lesson, or keep the question for the lesson that teaches it.
- Give no hint before the answer: use the `tldr` only to say how the page works, put no visual above the questions, select no option in the source, give all options of one question the same number of words, and put the right answer in a different place in each question.
- Include questions that the user answers in their own words.

## The markup

Make the page from the skeleton of [PAGE-BLOCKS.md](./PAGE-BLOCKS.md) and these blocks only, with no script and no stylesheet of yours. Each question is a `doc-ask` with the attribute `test` and an `id`. The page marks the answer and shows the explanation only after the reader presses Check.

```html
<doc-ask test id="q-run">                                   <!-- choose one: data-ok on the right one -->
  <p>What do you get when you run an image?</p>
  <label><input type="radio" name="q-run" value="a"> A new layer in the image</label>
  <label><input type="radio" name="q-run" value="b" data-ok> A process with a write layer</label>
  <div class="why">A run makes a <a href="0001-image.html#container">container</a>.</div>
</doc-ask>

<doc-ask test id="q-layer">                                 <!-- choose several: data-ok on each right one -->
  <p>What is true for a layer?</p>
  <label><input type="checkbox" name="q-layer" value="a" data-ok> Many images share one layer</label>
  <label><input type="checkbox" name="q-layer" value="b"> A container writes into the layer</label>
  <div class="why">…</div>
</doc-ask>

<doc-ask test id="q-order">                                 <!-- put in order: data-pos is the right place; mix the lines -->
  <p>Put the steps in order.</p>
  <ol class="rank" data-name="q-order"><li data-pos="2">docker build</li><li data-pos="1">Write the Dockerfile</li><li data-pos="3">docker run</li></ol>
  <div class="why">…</div>
</doc-ask>

<doc-ask test id="q-form">                                  <!-- match pairs: data-ok is one of the options -->
  <p>What is each concept physically?</p>
  <ul class="match" data-options="A text file|A process|A server"><li data-ok="A process">Container</li><li data-ok="A server">Registry</li></ul>
  <div class="why">…</div>
</doc-ask>

<doc-ask test id="q-predict">                               <!-- predict, then see the answer -->
  <p>You change one line of main.go. Which steps run again?</p>
  <textarea name="q-predict"></textarea>
  <div class="reveal">The steps after <code>COPY . .</code>. …</div>
</doc-ask>

<doc-ask test id="q-own">                                   <!-- a free answer: you judge it when the response arrives -->
  <p>Say in your own words how a container differs from a virtual machine.</p>
  <textarea name="q-own"></textarea>
</doc-ask>
```

- The first `<p>` is the question, 25 words at most. A second one can give the context. Each `name` is used one time on the page.
- A `.why` can hold a list.
