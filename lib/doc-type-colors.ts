export interface TypeColor {
  bg: string;
  text: string;
  accent: string;
  light: string;
}

export const DEFAULT_TYPE_COLORS: Record<string, TypeColor> = {
  Syllabus: {
    bg: "light-dark(#EDE9FE, color-mix(in srgb, #57068C 16%, transparent))",
    text: "light-dark(#5B21B6, #C4B5FD)",
    accent: "#57068C",
    light: "light-dark(#EDE9FE, color-mix(in srgb, #57068C 16%, transparent))",
  },
  "Lab Manual": {
    bg: "light-dark(#DBEAFE, color-mix(in srgb, #1D4ED8 16%, transparent))",
    text: "light-dark(#1D4ED8, #93C5FD)",
    accent: "#1D4ED8",
    light: "light-dark(#DBEAFE, color-mix(in srgb, #1D4ED8 16%, transparent))",
  },
  Lecture: {
    bg: "light-dark(#F0FDF4, color-mix(in srgb, #15803D 16%, transparent))",
    text: "light-dark(#15803D, #6EE7A0)",
    accent: "#15803D",
    light: "light-dark(#F0FDF4, color-mix(in srgb, #15803D 16%, transparent))",
  },
  Lab: {
    bg: "light-dark(#FEF3C7, color-mix(in srgb, #B45309 16%, transparent))",
    text: "light-dark(#B45309, #FBBF24)",
    accent: "#B45309",
    light: "light-dark(#FEF3C7, color-mix(in srgb, #B45309 16%, transparent))",
  },
  Rubric: {
    bg: "light-dark(#FFF1F2, color-mix(in srgb, #BE123C 16%, transparent))",
    text: "light-dark(#BE123C, #FDA4AF)",
    accent: "#BE123C",
    light: "light-dark(#FFF1F2, color-mix(in srgb, #BE123C 16%, transparent))",
  },
};

const FALLBACK: TypeColor = {
  bg: "light-dark(#F3F4F6, color-mix(in srgb, #6B7280 16%, transparent))",
  text: "light-dark(#374151, #C3BDCE)",
  accent: "#6B7280",
  light: "light-dark(#F3F4F6, color-mix(in srgb, #6B7280 16%, transparent))",
};

export function colorsForType(
  type: string | undefined,
  customColors?: Record<string, TypeColor>
): TypeColor {
  if (!type) return FALLBACK;
  const all = { ...DEFAULT_TYPE_COLORS, ...customColors };
  return all[type] ?? FALLBACK;
}

export function buildCustomTypeColor(accent: string): TypeColor {
  return {
    bg: `light-dark(${accent}18, color-mix(in srgb, ${accent} 12%, transparent))`,
    text: `light-dark(${accent}, color-mix(in srgb, ${accent} 55%, white))`,
    accent,
    light: `light-dark(${accent}15, color-mix(in srgb, ${accent} 12%, transparent))`,
  };
}
