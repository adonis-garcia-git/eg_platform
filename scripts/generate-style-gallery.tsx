// Renders the round-2 Eggbert style candidates (components/ui/eggbert-styles.tsx)
// plus the round-1 "Eureka" benchmark into a self-contained review gallery.
//
//   npx tsx scripts/generate-style-gallery.tsx [output.html]
//
// Each candidate is shown at 24/32/52/80/120px in NYU violet, gray fallback,
// and on-dark contexts, plus a 24px black-silhouette chip (the silhouette test).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { STYLE_CANDIDATES } from "../components/ui/eggbert-styles";
import { EggbertEureka } from "../components/ui/eggbert-variants";

const OUT = resolve(process.argv[2] ?? "eggbert-gallery2.html");
const SIZES = [24, 32, 52, 80, 120];

const CONTEXTS = [
  { label: "NYU violet", bg: "#57068C", dark: false },
  { label: "Gray fallback", bg: "#6B7280", dark: false },
  { label: "On dark", bg: "#A678D1", dark: true },
];

type Candidate = {
  name: string;
  lineage: string;
  rationale: string;
  benchmark?: boolean;
  Component: (props: { size?: number; bg?: string }) => React.ReactElement;
};

const candidates: Candidate[] = [
  {
    name: "Eureka",
    lineage: "Round-1 benchmark (unchanged)",
    rationale:
      "The one variant from the rejected set the captain responded to - included verbatim as the bar every new style has to beat.",
    benchmark: true,
    Component: EggbertEureka,
  },
  ...STYLE_CANDIDATES,
];

function svg(C: Candidate["Component"], size: number, bg: string): string {
  return renderToStaticMarkup(createElement(C, { size, bg }));
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function card(c: Candidate, i: number): string {
  const strips = CONTEXTS.map(
    (ctx) => `
    <div class="row${ctx.dark ? " dark" : ""}">
      <span class="rowlabel">${esc(ctx.label)}</span>
      <div class="cells">
        ${SIZES.map(
          (s) => `
        <div class="cell">
          ${svg(c.Component, s, ctx.bg)}
          <span class="px">${s}</span>
        </div>`
        ).join("")}
      </div>
    </div>`
  ).join("");

  return `
  <section class="card${c.benchmark ? " benchmark" : ""}">
    <header>
      <div class="headline">
        <span class="num">${c.benchmark ? "&#9733;" : i}</span>
        <h2>${esc(c.name)}</h2>
        <span class="lineage">${esc(c.lineage)}</span>
        <span class="sil" title="Silhouette test: pure black at 24px">
          ${svg(c.Component, 24, "#111111")}
          <span>24px silhouette</span>
        </span>
      </div>
      <p>${esc(c.rationale)}</p>
    </header>
    ${strips}
  </section>`;
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Eggbert Round 2 - Style Families</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap" rel="stylesheet">
<style>
  :root { color-scheme: light; }
  * { margin: 0; box-sizing: border-box; }
  body {
    font-family: "DM Sans", -apple-system, "Segoe UI", sans-serif;
    background: #F5F3F7; color: #1a1023; padding: 44px 32px 72px;
    line-height: 1.55;
  }
  .masthead { max-width: 1080px; margin: 0 auto 12px; }
  .masthead h1 { font-size: 27px; color: #57068C; letter-spacing: -0.02em; }
  .masthead > p { color: #5b4a6b; font-size: 14px; max-width: 760px; margin-top: 6px; }
  .rules {
    max-width: 1080px; margin: 18px auto 30px; font-size: 12.5px; color: #6b5b7b;
    display: flex; flex-wrap: wrap; gap: 8px;
  }
  .rules span {
    background: #EEE6F3; color: #57068C; border-radius: 999px; padding: 3px 12px;
  }
  .sheet { max-width: 1080px; margin: 0 auto; display: grid; gap: 22px; }
  .card {
    background: white; border: 1px solid #e6dff0; border-radius: 14px;
    padding: 22px 24px;
  }
  .card.benchmark { border: 1.5px dashed #b39cc9; background: #FBF9FD; }
  .card header { margin-bottom: 14px; }
  .headline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .card h2 { font-size: 17px; letter-spacing: -0.01em; }
  .num {
    background: #57068C; color: white; font-size: 11px; font-weight: 700;
    width: 21px; height: 21px; border-radius: 50%; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .benchmark .num { background: #9a86ad; }
  .lineage {
    font-size: 11.5px; color: #57068C; background: #EEE6F3;
    border-radius: 999px; padding: 2px 10px;
  }
  .benchmark .lineage { background: #e9e2ef; color: #6d5a80; }
  .sil {
    margin-left: auto; display: inline-flex; align-items: center; gap: 7px;
    font-size: 10.5px; color: #9a8aaa;
    background: #FAF9FC; border: 1px solid #eee7f5; border-radius: 8px;
    padding: 4px 9px;
  }
  .card header p { font-size: 13px; color: #6b5b7b; margin-top: 5px; max-width: 860px; }
  .row {
    display: flex; align-items: center; gap: 16px;
    padding: 12px 14px; border-radius: 10px; margin-top: 6px; background: #FAF9FC;
  }
  .row.dark { background: #18181B; }
  .rowlabel { font-size: 11px; color: #7a6a8a; width: 88px; flex-shrink: 0; }
  .row.dark .rowlabel { color: #a9a1b3; }
  .cells { display: flex; align-items: flex-end; gap: 22px; }
  .cell { display: flex; flex-direction: column; align-items: center; gap: 5px; }
  .cell .px { font-size: 10px; color: #9a8aaa; }
  .row.dark .px { color: #8a8494; }
  .footnote {
    max-width: 1080px; margin: 26px auto 0; font-size: 12px; color: #8a7a9a;
  }
</style>
</head>
<body>
  <div class="masthead">
    <h1>Eggbert, Round 2 - Seven Style Families</h1>
    <p>Every candidate is a different named design lineage executed on its own
    terms - not a costume change on a shared body. Same component contract as
    EggbertLogo (size/bg, recolorable, 64&#215;64 viewBox); each has its own
    redrawn reduction at &#8804;40px rather than a scaled-down copy.
    The round-1 &#8220;Eureka&#8221; is included unchanged as the benchmark.</p>
  </div>
  <div class="rules">
    <span>one line weight per style</span>
    <span>no gradients, gloss, or shadows</span>
    <span>silhouette-tested at 24px</span>
    <span>violet + at most one neutral</span>
    <span>wobble or exactness - never in between</span>
  </div>
  <div class="sheet">
    ${candidates.map((c, i) => card(c, i)).join("\n")}
  </div>
  <p class="footnote">Generated from components/ui/eggbert-styles.tsx on branch
  fm/eg-eggbert-redesign - the SVGs above are the literal component output, not
  redrawn mockups. Nothing in the app renders these yet.</p>
</body>
</html>
`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, html);
console.log(`wrote ${OUT} (${candidates.length} rows)`);
