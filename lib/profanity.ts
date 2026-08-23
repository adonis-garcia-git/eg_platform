// Tiny in-house profanity matcher. NOT comprehensive — flags only the most
// obvious cases for admin review. The Settings toggle controls whether this
// runs at all. Match is case-insensitive, whole-word with a few obfuscation
// allowances (digit/symbol substitution).

const TERMS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "cunt",
  "dick",
  "piss",
  "slut",
  "whore",
  "nigger",
  "nigga",
  "faggot",
  "retard",
];

const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
  "!": "i",
};

function normalize(input: string): string {
  return input
    .toLowerCase()
    .split("")
    .map((c) => LEET_MAP[c] ?? c)
    .join("")
    .replace(/[^a-z\s]/g, " ");
}

export function looksProfane(text: string): boolean {
  const norm = normalize(text);
  for (const term of TERMS) {
    const re = new RegExp(`\\b${term}\\b`, "i");
    if (re.test(norm)) return true;
  }
  return false;
}
