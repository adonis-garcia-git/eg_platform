"use client";

import { type ReactElement, type ReactNode } from "react";

// Round-2 mascot candidates. Unlike round 1 (variations on one smooth body),
// each candidate here executes a different named design lineage with that
// lineage's own conventions: line weight, texture, geometry, and its own
// simplification below SMALL_MAX (an honest redraw, not a shrink).
//
// Shared contract with EggbertLogo: props { size, bg }, 64x64 viewBox,
// recolorable via bg (gray fallback works), at most one supporting neutral.

interface MascotProps {
  size?: number;
  bg?: string;
}

// At or below this rendered size a candidate switches to its small cut.
const SMALL_MAX = 40;

function Svg({
  size,
  label,
  crisp = false,
  children,
}: {
  size: number;
  label: string;
  crisp?: boolean;
  children: ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={label}
      shapeRendering={crisp ? "crispEdges" : undefined}
      style={{ flexShrink: 0, display: "block" }}
    >
      {children}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// 1. "Inkwell" - vintage rubber-hose cartoon (Fleischer Studios, c. 1930).
// Ink-only drawing: one line weight, pie-cut eyes, boneless hose legs ending
// in bulb shoes. Small cut drops the legs and the pie notch (both are noise
// below 40px) and keeps dot eyes + smile at a heavier ink weight.
// ---------------------------------------------------------------------------

// Pie-cut eye: full disc with a wedge notch removed, facing notchDeg
// (screen degrees, clockwise from +x).
function pieEye(cx: number, cy: number, r: number, notchDeg: number): string {
  const half = 30;
  const a1 = ((notchDeg + half) * Math.PI) / 180;
  const a2 = ((notchDeg - half) * Math.PI) / 180;
  const p = (a: number) =>
    `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${cx} ${cy} L${p(a1)} A${r} ${r} 0 1 1 ${p(a2)}Z`;
}

const INK = 3.4;

export function EggbertRubberhose({ size = 32, bg = "#57068C" }: MascotProps) {
  const small = size <= SMALL_MAX;
  if (small) {
    return (
      <Svg size={size} label="Eggbert mascot, rubber-hose cartoon">
        <path
          d="M32 5.5C42.5 5.5 51 17 51 31 51 43.5 43 52.5 32 52.5 21 52.5 13 43.5 13 31 13 17 21.5 5.5 32 5.5Z"
          stroke={bg}
          strokeWidth="4"
        />
        <circle cx="25" cy="28" r="3.6" fill={bg} />
        <circle cx="39" cy="28" r="3.6" fill={bg} />
        <path
          d="M24 37.5Q32 45 40 37.5"
          stroke={bg}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg size={size} label="Eggbert mascot, rubber-hose cartoon">
      <path
        d="M32 7C41.5 7 49 17 49 29.5 49 40.5 41.8 48 32 48 22.2 48 15 40.5 15 29.5 15 17 22.5 7 32 7Z"
        stroke={bg}
        strokeWidth={INK}
      />
      <path d={pieEye(24.6, 26.5, 5.2, 225)} fill={bg} />
      <path d={pieEye(39.4, 26.5, 5.2, 315)} fill={bg} />
      <path
        d="M23.5 35Q32 43 40.5 35"
        stroke={bg}
        strokeWidth={INK}
        strokeLinecap="round"
      />
      <path
        d="M27 47.8C26.4 50.2 26.2 52.4 26.4 54.4"
        stroke={bg}
        strokeWidth={INK}
        strokeLinecap="round"
      />
      <path
        d="M37 47.8C37.6 50.2 37.8 52.4 37.6 54.4"
        stroke={bg}
        strokeWidth={INK}
        strokeLinecap="round"
      />
      <path
        d="M20.2 59C20.2 55.2 22.4 53.6 25.3 53.6 28.2 53.6 30.1 55.5 30.1 57.9L30.1 59Z"
        fill={bg}
      />
      <path
        d="M43.8 59C43.8 55.2 41.6 53.6 38.7 53.6 35.8 53.6 33.9 55.5 33.9 57.9L33.9 59Z"
        fill={bg}
      />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// 2. "Platform" - Japanese transit-mascot minimalism (the Suica-penguin
// school: flat single shape, tiny features set low, generous negative
// space, no outline). Small cut is the same drawing with features scaled
// up, exactly how transit signage handles distance legibility.
// ---------------------------------------------------------------------------

export function EggbertTransit({ size = 32, bg = "#57068C" }: MascotProps) {
  const small = size <= SMALL_MAX;
  const eyeR = small ? 2.9 : 2.1;
  const mouthRx = small ? 2.9 : 2.3;
  const mouthRy = small ? 2.1 : 1.7;
  return (
    <Svg size={size} label="Eggbert mascot, transit minimal">
      <path
        d="M32 6.5C42.8 6.5 51 18.5 51 33.5 51 47.5 43 57.5 32 57.5 21 57.5 13 47.5 13 33.5 13 18.5 21.2 6.5 32 6.5Z"
        fill={bg}
      />
      <circle cx="25.8" cy="32.5" r={eyeR} fill="white" />
      <circle cx="38.2" cy="32.5" r={eyeR} fill="white" />
      <ellipse cx="32" cy="40" rx={mouthRx} ry={mouthRy} fill="white" />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// 3. "Marginalia" - editorial spot illustration (magazine margin art):
// a single hand-drawn ink line with deliberate wobble, an open gap where
// the pen lifted, dot eyes at slightly uneven heights, one stray brow.
// Small cut: closed contour, heavier pen, no brow - a spot artist's
// thumbnail of the same drawing.
// ---------------------------------------------------------------------------

const PEN = 2.3;

export function EggbertSpot({ size = 32, bg = "#57068C" }: MascotProps) {
  const small = size <= SMALL_MAX;
  if (small) {
    return (
      <Svg size={size} label="Eggbert mascot, editorial spot">
        <path
          d="M31.7 7.6C38.9 7.3 45.8 13.7 48.6 22.9 51.5 32.4 49.9 43.6 44 49.8 38.3 55.8 28.4 56.4 21.9 51.5 15.6 46.7 12.7 37.8 14.2 28.9 15.7 20 21.4 10.4 28.4 8.1 29.5 7.8 30.6 7.6 31.7 7.6Z"
          stroke={bg}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="25.6" cy="30.5" r="2.6" fill={bg} />
        <circle cx="38.4" cy="30.2" r="2.6" fill={bg} />
        <path
          d="M25 39C28 43.4 34.8 43.8 39 38.6"
          stroke={bg}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg size={size} label="Eggbert mascot, editorial spot">
      <path
        d="M36.5 8.2C43 10.5 47.8 17.5 49.3 25.8 50.9 34.5 49.6 43.9 44.9 49.4 40.4 54.6 33.2 56.3 26.9 54.1 20.3 51.8 15.6 46.2 14.4 38.6 13.2 30.8 15 21.6 19.6 15.2 22.8 10.9 27.4 8.3 31.9 8"
        stroke={bg}
        strokeWidth={PEN}
        strokeLinecap="round"
      />
      <circle cx="25.4" cy="30.8" r="1.9" fill={bg} />
      <circle cx="37.8" cy="30.2" r="1.9" fill={bg} />
      <path
        d="M25.2 39.4C27.8 42.6 31.4 43.4 34.3 42.3 36.5 41.5 38.2 40 38.9 38.1"
        stroke={bg}
        strokeWidth={PEN}
        strokeLinecap="round"
      />
      <path
        d="M35.9 25.1C37.3 24.3 39 24.2 40.3 24.7"
        stroke={bg}
        strokeWidth={PEN}
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// 4. "Compass" - geometric modernist mark (Bauhaus / Paul Rand logic).
// The egg is a classical four-arc compass construction: base circle r=17.5
// at (32,37), two side arcs of radius 2r centered on the diameter's ends,
// cap arc r=17.5*(2-sqrt(2)). No face - two counterform circles punched
// straight through the shape. Small cut enlarges the counterforms only.
// ---------------------------------------------------------------------------

const COMPASS_EGG =
  "M14.5 37A17.5 17.5 0 0 0 49.5 37A35 35 0 0 0 39.25 12.25" +
  "A10.25 10.25 0 0 0 24.75 12.25A35 35 0 0 0 14.5 37Z";

function punchedCircle(cx: number, cy: number, r: number): string {
  return (
    `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}` +
    `A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`
  );
}

export function EggbertCompass({ size = 32, bg = "#57068C" }: MascotProps) {
  const r = size <= SMALL_MAX ? 4 : 2.6;
  return (
    <Svg size={size} label="Eggbert mascot, geometric modernist">
      <path
        d={COMPASS_EGG + punchedCircle(26, 29, r) + punchedCircle(38, 29, r)}
        fill={bg}
        fillRule="evenodd"
      />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// 5. "Unbroken" - continuous single-line drawing (Picasso one-liner /
// mid-century single-stroke logo). One path, never lifted: two eye arches,
// a bridge, the smile, then out and around the full contour. Small cut is
// a shorter program: contour flowing into a single interior smile.
// ---------------------------------------------------------------------------

const WIRE = 2.4;

const ONELINE_FULL =
  "M21.44 30.57A4 4 0 1 1 27.56 30.57" + // left eye drawn as a pen loop
  "C30.4 31.4 33.6 31.4 36.44 30.57" + // near-straight bridge under the nose
  "A4 4 0 1 1 42.56 30.57" + // right eye loop
  "C43.2 33.5 42.4 36.3 40.1 38.9" + // steep drop into the smile
  "C36.3 43.5 27.7 43.5 24.2 38.9" + // smile right-to-left
  "C22.7 37.2 20.7 36.5 18.4 36.9" + // exit toward the contour
  "C14.4 31.2 14.6 23.4 18.8 16.9" + // left side rising
  "C21.9 12.1 26.9 9 32 9" + // top
  "C37.1 9 42.1 12.2 45.2 17" + // right shoulder
  "C49.4 24.4 49.9 34.1 46.5 41.3" + // right side falling
  "C43.3 48 37 52.2 30.7 51.9" + // bottom
  "C26 51.7 21.4 49.2 18.9 45"; // ends lower-left, pen stops

const ONELINE_SMALL =
  "M24.2 39.2C27.2 44.2 36.4 44.2 39.4 39.2" + // pen lands, draws the smile
  "C41.6 37.4 45.1 36.6 47.9 34.9" + // exits to the right contour
  "C49.9 27.4 47.9 18.4 43.4 12.9" + // right side rising
  "C40.4 9.2 36.2 7.4 31.9 7.6" + // top
  "C24.9 7.9 18.4 13.4 15.9 21.9" + // left shoulder
  "C13.4 30.4 14.9 40.4 19.9 46.6" + // left side falling
  "C23.7 51.3 29.4 53.9 34.9 53.3" + // bottom
  "C39.9 52.7 44.4 49.7 46.9 44.9"; // ends lower-right, pen stops

export function EggbertOneline({ size = 32, bg = "#57068C" }: MascotProps) {
  const small = size <= SMALL_MAX;
  return (
    <Svg size={size} label="Eggbert mascot, continuous line">
      <path
        d={small ? ONELINE_SMALL : ONELINE_FULL}
        stroke={bg}
        strokeWidth={small ? 3.4 : WIRE}
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// 6. "Sprite" - 8-bit pixel mark (NES-era two-color sprite logic).
// Genuinely gridded: the large cut is a 16x16 sprite (4 units/cell), the
// small cut a 12x12 sprite (renders 2 device pixels per cell at 24px).
// Never anti-aliased, never rotated, no half pixels.
// ---------------------------------------------------------------------------

type PixelRun = [row: number, colStart: number, colEnd: number];

function pixelRects(runs: PixelRun[], cell: number, fill: string) {
  return runs.map(([row, c0, c1], i) => (
    <rect
      key={i}
      x={c0 * cell}
      y={row * cell}
      width={(c1 - c0 + 1) * cell}
      height={cell}
      fill={fill}
    />
  ));
}

const SPRITE16_BODY: PixelRun[] = [
  [1, 6, 9],
  [2, 5, 10],
  [3, 5, 10],
  [4, 4, 11],
  [5, 4, 11],
  [6, 3, 12],
  [7, 3, 12],
  [8, 2, 13],
  [9, 2, 13],
  [10, 2, 13],
  [11, 2, 13],
  [12, 3, 12],
  [13, 4, 11],
  [14, 5, 10],
];

const SPRITE16_FACE: PixelRun[] = [
  [7, 5, 6],
  [7, 9, 10],
  [8, 5, 6],
  [8, 9, 10],
  [10, 5, 5],
  [10, 10, 10],
  [11, 6, 9],
];

const SPRITE12_BODY: PixelRun[] = [
  [1, 5, 6],
  [2, 4, 7],
  [3, 4, 7],
  [4, 3, 8],
  [5, 2, 9],
  [6, 2, 9],
  [7, 2, 9],
  [8, 2, 9],
  [9, 3, 8],
  [10, 4, 7],
];

const SPRITE12_FACE: PixelRun[] = [
  [6, 4, 4],
  [6, 7, 7],
  [8, 5, 6],
];

export function EggbertPixel({ size = 32, bg = "#57068C" }: MascotProps) {
  const small = size <= SMALL_MAX;
  const cell = small ? 64 / 12 : 4;
  const body = small ? SPRITE12_BODY : SPRITE16_BODY;
  const face = small ? SPRITE12_FACE : SPRITE16_FACE;
  return (
    <Svg size={size} label="Eggbert mascot, 8-bit sprite" crisp>
      {pixelRects(body, cell, bg)}
      {pixelRects(face, cell, "white")}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// 7. "Blockprint" - linocut relief print. The silhouette is a 17-facet
// polygon (a carved edge is never a perfect curve), and every interior
// mark is carved away to paper: almond eyes, a crescent smile, and three
// gouge strokes following the form. Small cut keeps only the deep cuts -
// a smaller block takes fewer passes.
// ---------------------------------------------------------------------------

const BLOCK_EDGE =
  "M32 6.2L38.4 7.7 44.9 12.9 48.4 20.2 50.9 29.4 49.4 38.2 47.4 46.4 " +
  "41.4 53.4 34.4 56.2 26.9 55.4 20.2 51.6 15.4 44.4 13.2 35.9 14.4 27.2 " +
  "16.9 19.7 21.4 12.9 26.7 8.4Z";

const BLOCK_EYES =
  "M20.9 28.4C22.9 24.9 27.9 24.7 29.9 27.7 27.9 31.4 22.9 31.6 20.9 28.4Z" +
  "M34.1 27.7C36.1 24.7 41.1 24.9 43.1 28.4 41.1 31.6 36.1 31.4 34.1 27.7Z";

const BLOCK_MOUTH =
  "M23.9 37.4C26.9 43.4 37.1 43.4 40.1 37.4 38.9 47.4 25.1 47.4 23.9 37.4Z";

const BLOCK_GOUGES =
  "M16.9 38.4C17.6 42.9 19.6 46.9 22.6 49.9 18.9 47.7 16.2 43.4 15.4 38.9Z" +
  "M22.4 50.9C24.9 52.9 27.9 54.2 31.1 54.6 27.4 55.1 23.9 53.9 20.9 51.9Z" +
  "M46.4 21.4C47.7 24.4 48.4 27.7 48.6 30.9 47.7 27.9 46.7 24.9 45.2 22.4Z" +
  "M43.9 44.4C42.4 47.2 40.2 49.7 37.6 51.4 40.7 48.9 42.9 46.2 44.4 43.4Z";

const BLOCK_EYES_SMALL =
  "M20.4 28.6C22.6 24.7 28.1 24.5 30.3 27.9 28.1 31.9 22.6 32.1 20.4 28.6Z" +
  "M33.7 27.9C35.9 24.5 41.4 24.7 43.6 28.6 41.4 32.1 35.9 31.9 33.7 27.9Z";

const BLOCK_MOUTH_SMALL =
  "M23.4 36.9C26.6 43.4 37.4 43.4 40.6 36.9 38.9 46.9 25.1 46.9 23.4 36.9Z";

export function EggbertLinocut({ size = 32, bg = "#57068C" }: MascotProps) {
  const small = size <= SMALL_MAX;
  const d = small
    ? BLOCK_EDGE + BLOCK_EYES_SMALL + BLOCK_MOUTH_SMALL
    : BLOCK_EDGE + BLOCK_EYES + BLOCK_MOUTH + BLOCK_GOUGES;
  return (
    <Svg size={size} label="Eggbert mascot, linocut">
      <path d={d} fill={bg} fillRule="evenodd" />
    </Svg>
  );
}

// ---------------------------------------------------------------------------

export const STYLE_CANDIDATES: {
  name: string;
  lineage: string;
  rationale: string;
  Component: (props: MascotProps) => ReactElement;
}[] = [
  {
    name: "Inkwell",
    lineage: "Vintage rubber-hose cartoon (Fleischer Studios, c. 1930)",
    rationale:
      "Pie-cut eyes and boneless hose legs give Eggbert period charm in a single ink weight - the legs make the silhouette unmistakable.",
    Component: EggbertRubberhose,
  },
  {
    name: "Platform",
    lineage: "Japanese transit-mascot minimalism (Suica-penguin school)",
    rationale:
      "One flat shape, tiny low-set features, generous negative space - calm enough to live next to real coursework every day.",
    Component: EggbertTransit,
  },
  {
    name: "Marginalia",
    lineage: "Editorial spot illustration (hand-drawn magazine margin art)",
    rationale:
      "A single wobbly pen line with a lifted-pen gap and one stray brow - the deliberate imperfection reads human, not generated.",
    Component: EggbertSpot,
  },
  {
    name: "Compass",
    lineage: "Geometric modernist mark (Bauhaus four-arc egg construction)",
    rationale:
      "The egg drawn only with a compass - four exact circular arcs - and two counterform eyes punched through; the most logo-like of the set.",
    Component: EggbertCompass,
  },
  {
    name: "Unbroken",
    lineage: "Continuous single-line drawing (Picasso one-liner tradition)",
    rationale:
      "Face and contour in one never-lifted stroke - an engineer's elegant proof that one line is enough.",
    Component: EggbertOneline,
  },
  {
    name: "Sprite",
    lineage: "8-bit pixel mark (NES-era two-color sprite)",
    rationale:
      "A genuine 16px grid at full size and a redrawn 12px grid for avatars - honest pixels, zero anti-aliasing, instant nostalgia.",
    Component: EggbertPixel,
  },
  {
    name: "Blockprint",
    lineage: "Linocut relief print (Expressionist block-printing)",
    rationale:
      "Faceted carved edge and gouge marks cut to paper - bold, tactile, and the strongest pure silhouette of the set.",
    Component: EggbertLinocut,
  },
];
