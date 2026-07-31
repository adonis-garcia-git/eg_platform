"use client";

import { useId, type ReactElement } from "react";
import { EggbertLogo } from "./eggbert-logo";

// Candidate mascot directions for Eggbert. Each component is a drop-in
// replacement for EggbertLogo (same size/bg API and defaults) so the chosen
// one can be promoted without touching any consumer. None of these are
// rendered by the app until a pick is made.

interface MascotProps {
  size?: number;
  bg?: string;
}

const BODY =
  "M32 5.5C43.5 5.5 53 19 53 35.5 53 49.5 43.8 58.5 32 58.5 20.2 58.5 11 49.5 11 35.5 11 19 20.5 5.5 32 5.5Z";

const LIGHT_VIOLET = "#EEE6F3";
const TEAL = "#00B8A2";
const PUPIL = "#2A0E45";

const DETAIL_MIN_SIZE = 40;

function Svg({
  size,
  label,
  children,
}: {
  size: number;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={label}
      style={{ flexShrink: 0, display: "block" }}
    >
      {children}
    </svg>
  );
}

function ShadedBody({
  bg,
  sheen = 0.3,
  shade = 0.18,
}: {
  bg: string;
  sheen?: number;
  shade?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const sheenId = `egv-sheen-${uid}`;
  const shadeId = `egv-shade-${uid}`;
  return (
    <>
      <defs>
        <linearGradient id={sheenId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity={sheen} />
          <stop offset="0.5" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.55" stopColor="black" stopOpacity="0" />
          <stop offset="1" stopColor="black" stopOpacity={shade} />
        </linearGradient>
      </defs>
      <path d={BODY} fill={bg} />
      <path d={BODY} fill={`url(#${sheenId})`} />
      <path d={BODY} fill={`url(#${shadeId})`} />
      <ellipse
        cx="20.5"
        cy="27"
        rx="3.4"
        ry="6"
        transform="rotate(-22 20.5 27)"
        fill="white"
        opacity="0.16"
      />
    </>
  );
}

function Outline() {
  return <path d={BODY} stroke="white" strokeOpacity="0.45" strokeWidth="2" />;
}

function SimpleFace({ dy = 0 }: { dy?: number }) {
  return (
    <>
      <ellipse cx="24.8" cy={31.5 + dy} rx="3.9" ry="5" fill="white" />
      <ellipse cx="39.2" cy={31.5 + dy} rx="3.9" ry="5" fill="white" />
      <path
        d={`M25.5 ${40.5 + dy}Q32 ${45.5 + dy} 38.5 ${40.5 + dy}`}
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </>
  );
}

function RichFace({ dy = 0 }: { dy?: number }) {
  return (
    <>
      <ellipse cx="24.8" cy={34.5 + dy} rx="3.7" ry="4.7" fill="white" />
      <ellipse cx="39.2" cy={34.5 + dy} rx="3.7" ry="4.7" fill="white" />
      <ellipse cx="25.2" cy={35.2 + dy} rx="2.1" ry="2.9" fill={PUPIL} />
      <ellipse cx="39.6" cy={35.2 + dy} rx="2.1" ry="2.9" fill={PUPIL} />
      <circle cx="24.4" cy={33.6 + dy} r="1" fill="white" />
      <circle cx="38.8" cy={33.6 + dy} r="1" fill="white" />
      <circle cx="26.1" cy={36.6 + dy} r="0.5" fill="white" opacity="0.8" />
      <circle cx="40.5" cy={36.6 + dy} r="0.5" fill="white" opacity="0.8" />
      <ellipse
        cx="18.6"
        cy={40.5 + dy}
        rx="3.2"
        ry="2"
        fill="white"
        opacity="0.22"
      />
      <ellipse
        cx="45.4"
        cy={40.5 + dy}
        rx="3.2"
        ry="2"
        fill="white"
        opacity="0.22"
      />
      <path
        d={`M25.5 ${43.5 + dy}Q32 ${48.5 + dy} 38.5 ${43.5 + dy}`}
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </>
  );
}

export function EggbertClassic({ size = 32, bg = "#57068C" }: MascotProps) {
  return (
    <Svg size={size} label="Eggbert mascot, classic mark">
      <path d={BODY} fill={bg} />
      <circle cx="25.3" cy="31" r="2.7" fill="white" />
      <circle cx="38.7" cy="31" r="2.7" fill="white" />
      <path
        d="M25.5 39.5Q32 44.5 38.5 39.5"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <Outline />
    </Svg>
  );
}

export function EggbertClean({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, clean egg">
      <ShadedBody bg={bg} />
      {detailed ? <RichFace dy={-1.5} /> : <SimpleFace />}
      <Outline />
    </Svg>
  );
}

export function EggbertHardHat({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, hard hat">
      <ShadedBody bg={bg} />
      {detailed ? <RichFace dy={1} /> : <SimpleFace dy={1} />}
      <Outline />
      <path
        d="M17.5 21C17.5 11.5 23.5 6 32 6 40.5 6 46.5 11.5 46.5 21Z"
        fill={LIGHT_VIOLET}
      />
      {detailed && (
        <rect x="29" y="7.5" width="6" height="13.5" rx="3" fill="white" opacity="0.55" />
      )}
      <rect x="12.5" y="20.2" width="39" height="4.8" rx="2.4" fill={LIGHT_VIOLET} />
      {detailed && (
        <rect x="14" y="25" width="36" height="1.6" rx="0.8" fill="black" opacity="0.12" />
      )}
    </Svg>
  );
}

export function EggbertGrad({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, graduation cap">
      <ShadedBody bg={bg} />
      {detailed ? <RichFace dy={1.5} /> : <SimpleFace dy={1.5} />}
      <Outline />
      <polygon
        points="32,4.5 53,13 32,21.5 11,13"
        fill={PUPIL}
        stroke="white"
        strokeOpacity="0.35"
        strokeWidth="1"
      />
      {detailed && (
        <>
          <circle cx="32" cy="13" r="1.4" fill="white" opacity="0.5" />
          <path
            d="M32 13 47 14.5 47.5 23"
            stroke={TEAL}
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="47.5" cy="25" r="2" fill={TEAL} />
        </>
      )}
    </Svg>
  );
}

export function EggbertScholar({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, scholar glasses">
      <ShadedBody bg={bg} />
      {detailed ? (
        <>
          <ellipse cx="24.8" cy="33.5" rx="3" ry="3.8" fill="white" />
          <ellipse cx="39.2" cy="33.5" rx="3" ry="3.8" fill="white" />
          <ellipse cx="25.1" cy="34" rx="1.9" ry="2.6" fill={PUPIL} />
          <ellipse cx="39.5" cy="34" rx="1.9" ry="2.6" fill={PUPIL} />
          <circle cx="24.3" cy="32.6" r="0.9" fill="white" />
          <circle cx="38.7" cy="32.6" r="0.9" fill="white" />
          <circle cx="24.8" cy="33.5" r="7" stroke={LIGHT_VIOLET} strokeWidth="2" />
          <circle cx="39.2" cy="33.5" r="7" stroke={LIGHT_VIOLET} strokeWidth="2" />
          <path
            d="M30.5 32.5Q32 31.5 33.5 32.5"
            stroke={LIGHT_VIOLET}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M17.8 32.5 13.5 30.5M46.2 32.5 50.5 30.5"
            stroke={LIGHT_VIOLET}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <ellipse cx="17.6" cy="42.5" rx="3" ry="1.9" fill="white" opacity="0.2" />
          <ellipse cx="46.4" cy="42.5" rx="3" ry="1.9" fill="white" opacity="0.2" />
          <path
            d="M26 44Q32 48.5 38 44"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      ) : (
        <SimpleFace />
      )}
      <Outline />
    </Svg>
  );
}

export function EggbertMark({ size = 32, bg = "#57068C" }: MascotProps) {
  return (
    <Svg size={size} label="Eggbert mascot, geometric mark">
      <path d={BODY} fill={bg} />
      <path
        d="M11.2 38 18 33.5 25 38.5 32 34 39 38.5 46 33.5 52.8 38C52.5 49 43.5 58.5 32 58.5 20.5 58.5 11.5 49 11.2 38Z"
        fill={LIGHT_VIOLET}
      />
      <circle cx="25" cy="24.5" r="3.1" fill="white" />
      <circle cx="39" cy="24.5" r="3.1" fill="white" />
    </Svg>
  );
}

export function EggbertOutline({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, line art">
      <path d={BODY} stroke={bg} strokeWidth="2.6" />
      <circle cx="25.3" cy={detailed ? 33.5 : 31.5} r="2.5" fill={bg} />
      <circle cx="38.7" cy={detailed ? 33.5 : 31.5} r="2.5" fill={bg} />
      <path
        d={detailed ? "M25.5 41.5Q32 47 38.5 41.5" : "M25.5 40Q32 45.5 38.5 40"}
        stroke={bg}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {detailed && (
        <>
          <path
            d="M15 23.5Q32 15.5 49 23.5"
            stroke={bg}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="24.5" cy="15.5" r="5.6" stroke={bg} strokeWidth="2" />
          <circle cx="39.5" cy="15.5" r="5.6" stroke={bg} strokeWidth="2" />
        </>
      )}
    </Svg>
  );
}

export function EggbertDimensional({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, dimensional">
      <ellipse cx="32" cy="60" rx="15" ry="2.6" fill="black" opacity="0.18" />
      <ShadedBody bg={bg} sheen={0.45} shade={0.3} />
      <path
        d="M18.5 20Q22 12.5 30 9.5"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.5"
      />
      {detailed ? <RichFace dy={-1} /> : <SimpleFace />}
      <Outline />
    </Svg>
  );
}

export function EggbertEureka({ size = 32, bg = "#57068C" }: MascotProps) {
  const detailed = size >= DETAIL_MIN_SIZE;
  return (
    <Svg size={size} label="Eggbert mascot, eureka moment">
      <g transform="rotate(-6 32 34)">
        <ShadedBody bg={bg} />
        {detailed ? (
          <>
            <path
              d="M21.5 33Q24.8 29.5 28 33M36 33Q39.2 29.5 42.5 33"
              stroke="white"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M25.5 40.5Q32 48.5 38.5 40.5Z" fill="white" />
            <ellipse cx="19" cy="39.5" rx="3.2" ry="2" fill="white" opacity="0.22" />
            <ellipse cx="45" cy="39.5" rx="3.2" ry="2" fill="white" opacity="0.22" />
          </>
        ) : (
          <SimpleFace />
        )}
        <Outline />
      </g>
      {detailed && (
        <path
          d="M51 5 49.5 9M57 11 53 12.5M54.5 18.5 51.5 16"
          stroke={TEAL}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
    </Svg>
  );
}

export const MASCOT_VARIANTS: {
  name: string;
  description: string;
  Component: (props: MascotProps) => ReactElement;
}[] = [
  {
    name: "Engineer Goggles",
    description:
      "The current redesign: safety goggles pushed up on the head, gradient depth, expressive face.",
    Component: EggbertLogo,
  },
  {
    name: "Clean Egg",
    description:
      "The same polished character with no prop - the face and shading do all the work.",
    Component: EggbertClean,
  },
  {
    name: "Hard Hat",
    description:
      "Site-safety energy with a bold hat silhouette that still reads at tiny sizes.",
    Component: EggbertHardHat,
  },
  {
    name: "Grad Cap",
    description:
      "Academic Eggbert: mortarboard with a teal tassel, nodding to the course-assistant role.",
    Component: EggbertGrad,
  },
  {
    name: "Scholar",
    description:
      "Round glasses TA - bookish and approachable, glasses drop out at small sizes.",
    Component: EggbertScholar,
  },
  {
    name: "Geometric Mark",
    description:
      "Abstract flat logo: cracked-shell geometry, no outlines - most logo-like of the set.",
    Component: EggbertMark,
  },
  {
    name: "Line Art",
    description:
      "Single-weight outline style that inherits any brand color; goggles motif at large sizes.",
    Component: EggbertOutline,
  },
  {
    name: "Dimensional",
    description:
      "Maximum depth: stronger gloss, grounded drop shadow - built for hero placements.",
    Component: EggbertDimensional,
  },
  {
    name: "Classic Dots",
    description:
      "Flat minimal refinement of the original mark: dot eyes, pure geometry, no gradients.",
    Component: EggbertClassic,
  },
  {
    name: "Eureka",
    description:
      "Wildcard: tilted with delight and a teal spark of insight - the lab aha moment.",
    Component: EggbertEureka,
  },
];
