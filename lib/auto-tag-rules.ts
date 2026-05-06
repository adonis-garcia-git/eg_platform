/**
 * Pattern-based auto-tagging for EG 1004 course documents.
 * Returns the best-matching category name, or null if no rule matches
 * (in which case the caller should fall back to LLM classification).
 *
 * Order matters — first match wins. Most specific rules go first.
 */

export const KNOWN_CATEGORIES = [
  "Syllabus & Policies",
  "Lectures",
  "Recitations",
  "Labs",
  "Skills Workshops",
  "Prototyping & Tools",
  "SLDP",
  "Rubrics",
  "Writing Resources",
  "Archives",
] as const;

export type CategoryName = (typeof KNOWN_CATEGORIES)[number];

interface Rule {
  category: CategoryName;
  test: (haystack: string) => boolean;
}

function any(...patterns: RegExp[]): (s: string) => boolean {
  return (s) => patterns.some((p) => p.test(s));
}

const RULES: Rule[] = [
  // Archives — straightforward by extension/manifest naming
  {
    category: "Archives",
    test: any(/\bzip\b/i, /(?:vex_libraries|fritzing|opencv|fusion_360_parts)/i),
  },

  // Rubrics — anything with "rubric" in the name
  {
    category: "Rubrics",
    test: any(/\brubric\b/i),
  },

  // Skills Workshops — specific phrasing
  {
    category: "Skills Workshops",
    test: any(/skills?\s*workshop/i, /\bsw\d+\b/i),
  },

  // Labs — "Lab N" or "Prelab"
  {
    category: "Labs",
    test: any(/\blab\s*\d+\b/i, /\bprelab\b/i),
  },

  // Lectures
  {
    category: "Lectures",
    test: any(/\blecture\s*\d+/i, /semester[- ]in[- ]review/i),
  },

  // Recitations
  {
    category: "Recitations",
    test: any(/\brecitation\s*\d+/i, /\brec\s*\d+\b/i, /community\s*agreements/i),
  },

  // SLDP — Semester Long Design Project, milestones, tracks
  {
    category: "SLDP",
    test: any(
      /\bsldp\b/i,
      /semester[- ]long\s*design/i,
      /\btrack\s*\d+\b/i,
      /\bmilestone\s*\d+\b/i,
      /engineering\s*notebook/i,
      /project\s*schedule\s*template/i,
      /teamwork[_\s]agreement/i,
      /purchasing\s*process/i,
      /design\s*challenge/i,
      /final\s*presentation/i,
    ),
  },

  // Prototyping & Tools — engineering-specific tooling
  {
    category: "Prototyping & Tools",
    test: any(
      /3d\s*printing/i,
      /emblem/i,
      /\barduino\b/i,
      /bambu/i,
      /laser\s*cutting/i,
      /\bvex\b/i,
      /\bsensors?\b/i,
      /raspberry\s*pi/i,
      /virtual\s*circuit/i,
      /circuit\s*simulation/i,
      /robot\s*construction/i,
      /\bcad\b/i,
      /lift\s*&?\s*claw/i,
      /prototyping\s*guide/i,
    ),
  },

  // Writing Resources — style guides, sample memos/reports, templates for writing
  {
    category: "Writing Resources",
    test: any(
      /style\s*guide/i,
      /\bsample\s*(?:lab|memo|fdr|cover|tech)/i,
      /sample\s*tech\s*memo/i,
      /sample\s*lab/i,
      /sample\s*memo/i,
      /sample\s*fdr/i,
      /sample\s*cover\s*letter/i,
      /tech\s*memo/i,
      /\bcover\s*letter/i,
      /resume\s*critique/i,
      /writing\s*procedures/i,
      /describing\s*data/i,
      /tables.*graphs.*equations/i,
      /equations.*tables.*graphs/i,
      /fdr\s*template/i,
    ),
  },

  // Syllabus & Policies — anything course-info / admin
  {
    category: "Syllabus & Policies",
    test: any(
      /\bsyllabus\b/i,
      /grading.*policies/i,
      /lateness\s*policies/i,
      /absence/i,
      /software\s*requirements/i,
      /how\s*to\s*use\s*course/i,
      /course\s*content\s*schedule/i,
    ),
  },
];

export interface AutoTagInput {
  title?: string;
  fileName?: string;
  originalFileName?: string;
}

export function matchCategoryByPattern(
  input: AutoTagInput
): CategoryName | null {
  const haystack = [
    input.title ?? "",
    input.fileName ?? "",
    input.originalFileName ?? "",
  ]
    .filter(Boolean)
    .join(" | ");

  for (const rule of RULES) {
    if (rule.test(haystack)) return rule.category;
  }
  return null;
}
