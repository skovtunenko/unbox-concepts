/* page.js: the runtime of every lesson, reference and self-check page of unbox-concepts.
   DO NOT READ THIS FILE TO WRITE A PAGE. The markup of every block is in PAGE-BLOCKS.md of the skill.
   One file, no dependencies. It registers the <doc-*> elements, builds the contents list,
   and collects answers, comments and requests into one response that the reader copies to the agent.
   Adapted from the html-plan runtime (htmlplan.js, Apache-2.0); each changed place starts with "ubc:".
   The pure parsers are on globalThis.HtmlPlan, so scripts/page.mjs can check a page with them.
   page.js is built from the parts in build/productivity/unbox-concepts/page/js/ by build.mjs of that folder: a change goes into a part, not into page.js. */
(function () {
'use strict';
