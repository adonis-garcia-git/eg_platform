export interface TypeColor {
  bg: string;
  text: string;
  accent: string;
  light: string;
}

export const DEFAULT_TYPE_COLORS: Record<string, TypeColor> = {
  Syllabus: {
    bg: "#EDE9FE",
    text: "#5B21B6",
    accent: "#57068C",
    light: "#EDE9FE",
  },
  "Lab Manual": {
    bg: "#DBEAFE",
    text: "#1D4ED8",
    accent: "#1D4ED8",
    light: "#DBEAFE",
  },
  Lecture: {
    bg: "#F0FDF4",
    text: "#15803D",
    accent: "#15803D",
    light: "#F0FDF4",
  },
  Lab: {
    bg: "#FEF3C7",
    text: "#B45309",
    accent: "#B45309",
    light: "#FEF3C7",
  },
  Rubric: {
    bg: "#FFF1F2",
    text: "#BE123C",
    accent: "#BE123C",
    light: "#FFF1F2",
  },
};

const FALLBACK: TypeColor = {
  bg: "#F3F4F6",
  text: "#374151",
  accent: "#6B7280",
  light: "#F3F4F6",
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
    bg: accent + "18",
    text: accent,
    accent,
    light: accent + "15",
  };
}
