#!/usr/bin/env node
// Writes compositions/captions.html from assets/caption-groups.json.
//
//   node scripts/build-captions.mjs
//
// Each group is a timed `.clip` written in the HTML (one caption track host in index.html),
// so Studio edits them like any other clip. The timeline opens a group at or before its first
// word, exits it with a hard kill at its end, and lights each word as the voice reaches it.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const groups = JSON.parse(readFileSync(join(projectDir, "assets/caption-groups.json"), "utf8"));

// Words the narration leans on: drawn in near-white before they are spoken.
const emphasized = new Set([
  "penche",
  "tombe",
  "Pourquoi?",
  "cède",
  "s'incline.",
  "compensent.",
  "courbure",
  "siècle,",
  "sauve.",
  "tasser.",
  "4",
  "degrés,",
  "15",
  "centimètres.",
  "gravité",
  "base.",
  "tombera",
]);

const pad = (n) => Number(n).toFixed(2);
const groupsHtml = groups
  .map((g, i) => {
    const words = g.words
      .map(
        (w, j) =>
          `<span class="cw${emphasized.has(w.text) ? " cw-em" : ""}" id="cap-${i}-w${j}">${w.text}</span>`,
      )
      .join(" ");
    return `      <div
        id="cap-${i}"
        class="clip cap-group"
        data-start="${pad(Math.max(0.1, g.start - 0.15))}"
        data-duration="${pad(g.end - Math.max(0.1, g.start - 0.15) + 0.12)}"
        data-track-index="1"
      >
        <div class="cap-box">${words}</div>
      </div>`;
  })
  .join("\n");

const tweens = groups
  .map((g, i) => {
    const open = Number(Math.max(0.1, g.start - 0.15).toFixed(2));
    const exit = Number((g.end - 0.12).toFixed(2));
    const kill = Number(g.end.toFixed(2));
    const lit = g.words
      .map(
        (w, j) =>
          `      tl.set("#cap-${i}-w${j}", { color: "#8be28a", fontWeight: 800 }, ${w.start});`,
      )
      .join("\n");
    return `    // ${g.words.map((w) => w.text).join(" ")}
    tl.fromTo(
      "#cap-${i} .cap-box",
      { opacity: 0, y: 14, filter: "blur(6px)" },
      { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.2, ease: "power3.out" },
      ${open},
    );
${lit}
    tl.to("#cap-${i} .cap-box", { opacity: 0, y: -8, duration: 0.12, ease: "power2.in" }, ${exit});
    tl.set("#cap-${i} .cap-box", { opacity: 0, visibility: "hidden" }, ${kill});`;
  })
  .join("\n\n");

const html = `<template>
  <style>
    #root {
      position: absolute;
      inset: 0;
      overflow: visible;
      pointer-events: none;
    }
    /* Portrait safe area: the caption's bottom edge stays at y 1240, above the 1248 limit
       every 9:16 platform leaves clear (references/types/vertical.md). */
    .cap-group {
      position: absolute;
      left: 0;
      right: 0;
      top: 1112px;
      height: 112px;
      display: flex;
      align-items: center;
      /* TikTok's action rail narrows the safe area to 780 px below y 840: centre on x 450. */
      justify-content: center;
      padding-right: 180px;
    }
    .cap-box {
      display: inline-block;
      max-width: 660px;
      padding: 10px 26px;
      border-radius: 14px;
      background: rgba(26, 26, 26, 0.92);
      border: 1px solid rgba(224, 223, 219, 0.25);
      font-family: Inter, sans-serif;
      font-size: 46px;
      font-weight: 700;
      line-height: 1.22;
      letter-spacing: -0.01em;
      color: #f6f5f1;
      text-align: center;
      overflow: visible;
      opacity: 0;
    }
    .cw {
      display: inline-block;
      color: #e6e4de;
      transition: none;
    }
    .cw-em {
      color: #f6f5f1;
    }
  </style>
  <div id="root" data-composition-id="captions" data-width="1080" data-height="1920">
${groupsHtml}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${tweens}
    window.__timelines["captions"] = tl;
  </script>
</template>
`;

writeFileSync(join(projectDir, "compositions/captions.html"), html);
console.log(`captions.html: ${groups.length} groups`);
