"use client";

import { useId } from "react";

interface EggbertLogoProps {
  size?: number;
  bg?: string;
}

// Egg silhouette in a 64x64 viewBox, reused for the body fill, the two
// shading overlays, and the outline so they always stay in register.
const BODY =
  "M32 5.5C43.5 5.5 53 19 53 35.5 53 49.5 43.8 58.5 32 58.5 20.2 58.5 11 49.5 11 35.5 11 19 20.5 5.5 32 5.5Z";

const LIGHT_VIOLET = "#EEE6F3";
const TEAL = "#00B8A2";
const PUPIL = "#2A0E45";

// Below this pixel size the goggles, pupils, and blush drop out so the
// face stays readable at avatar sizes (24-32px).
const DETAIL_MIN_SIZE = 40;

export function EggbertLogo({ size = 32, bg = "#57068C" }: EggbertLogoProps) {
  // Gradient ids must be unique per instance (several Eggberts can share a
  // page); useId output is sanitized so it stays a valid url() fragment.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const sheenId = `eggbert-sheen-${uid}`;
  const shadeId = `eggbert-shade-${uid}`;
  const detailed = size >= DETAIL_MIN_SIZE;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Eggbert, the EG course mascot"
      style={{ flexShrink: 0, display: "block" }}
    >
      <defs>
        <linearGradient id={sheenId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.3" />
          <stop offset="0.5" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.55" stopColor="black" stopOpacity="0" />
          <stop offset="1" stopColor="black" stopOpacity="0.18" />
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

      {detailed ? (
        <>
          {/* Safety goggles pushed up on the head */}
          <path
            d="M13.8 24.5Q32 15 50.2 24.5"
            stroke="rgba(0,0,0,0.3)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <rect
            x="29.1"
            y="13.8"
            width="5.8"
            height="3.4"
            rx="1.7"
            fill={LIGHT_VIOLET}
          />
          {[24.5, 39.5].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="15.5" r="7" fill={LIGHT_VIOLET} />
              <circle cx={cx} cy="15.5" r="5.1" fill="white" />
              <circle cx={cx} cy="15.5" r="5.1" fill={TEAL} opacity="0.16" />
              <circle
                cx={cx}
                cy="15.5"
                r="5.1"
                stroke="rgba(0,0,0,0.15)"
                strokeWidth="0.8"
              />
              <path
                d={`M${cx - 2.9} 14.7Q${cx - 2.6} 12.6 ${cx - 0.9} 12.4`}
                stroke="white"
                strokeWidth="1.3"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
          ))}

          {/* Face */}
          <ellipse cx="24.8" cy="34.5" rx="3.7" ry="4.7" fill="white" />
          <ellipse cx="39.2" cy="34.5" rx="3.7" ry="4.7" fill="white" />
          <ellipse cx="25.2" cy="35.2" rx="2.1" ry="2.9" fill={PUPIL} />
          <ellipse cx="39.6" cy="35.2" rx="2.1" ry="2.9" fill={PUPIL} />
          <circle cx="24.4" cy="33.6" r="1" fill="white" />
          <circle cx="38.8" cy="33.6" r="1" fill="white" />
          <circle cx="26.1" cy="36.6" r="0.5" fill="white" opacity="0.8" />
          <circle cx="40.5" cy="36.6" r="0.5" fill="white" opacity="0.8" />
          <ellipse
            cx="18.6"
            cy="40.5"
            rx="3.2"
            ry="2"
            fill="white"
            opacity="0.22"
          />
          <ellipse
            cx="45.4"
            cy="40.5"
            rx="3.2"
            ry="2"
            fill="white"
            opacity="0.22"
          />
          <path
            d="M25.5 43.5Q32 48.5 38.5 43.5"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <ellipse cx="24.8" cy="31.5" rx="3.9" ry="5" fill="white" />
          <ellipse cx="39.2" cy="31.5" rx="3.9" ry="5" fill="white" />
          <path
            d="M25.5 40.5Q32 45.5 38.5 40.5"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      )}

      <path
        d={BODY}
        stroke="white"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
    </svg>
  );
}
