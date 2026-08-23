"use client";

import { useEffect, useMemo, useState } from "react";
import { Streamdown, type DiagramPlugin } from "streamdown";
import { code } from "@streamdown/code";
import { createMathPlugin } from "@streamdown/math";
import { cn } from "@/lib/utils";
import "katex/dist/katex.min.css";
import "streamdown/styles.css";

const math = createMathPlugin({ singleDollarTextMath: true });

// Mermaid is ~0.5 MB of first-load JS if imported statically, so the plugin
// is fetched lazily after mount. Diagram blocks defer rendering until they
// scroll into view, which gives the chunk plenty of time to arrive.
let cachedMermaid: DiagramPlugin | null = null;

function useMermaidPlugin(): DiagramPlugin | null {
  const [plugin, setPlugin] = useState<DiagramPlugin | null>(cachedMermaid);

  useEffect(() => {
    if (plugin) return;
    let cancelled = false;
    import("@streamdown/mermaid").then((mod) => {
      cachedMermaid = mod.mermaid;
      if (!cancelled) setPlugin(mod.mermaid);
    });
    return () => {
      cancelled = true;
    };
  }, [plugin]);

  return plugin;
}

// Claude emits LaTeX with \(...\) / \[...\] delimiters as often as with
// dollar signs, but remark-math only parses the dollar forms. Code spans,
// fences, and explicit math spans are captured as protected segments; the
// backslash math forms are converted to dollar form, and everything else is
// treated as prose.
const PROTECTED_SEGMENTS =
  /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;

// A "$" that starts a plain money amount ($5, $10.99, $1,000) rather than a
// formula. Escaping it keeps remark-math from pairing two prices in one
// sentence into a bogus inline formula ("costs $5 and $10" stays prose).
const CURRENCY_DOLLAR = /\$(?=\d+(?:[.,]\d+)*(?:[\s.,;:!?)\]}]|$))/g;

export function normalizeMathDelimiters(text: string): string {
  return text
    .split(PROTECTED_SEGMENTS)
    .map((segment, index) => {
      // Odd indices are the captured protected segments.
      if (index % 2 === 1) {
        if (segment.startsWith("\\[")) return `$$${segment.slice(2, -2)}$$`;
        if (segment.startsWith("\\(")) return `$${segment.slice(2, -2)}$`;
        return segment;
      }
      return segment.replace(CURRENCY_DOLLAR, "\\$");
    })
    .join("");
}

interface ChatMarkdownProps {
  children: string;
  className?: string;
  /** react-markdown-style element overrides (e.g. citation-marker links). */
  components?: React.ComponentProps<typeof Streamdown>["components"];
}

// Rich markdown renderer for assistant messages: GFM + KaTeX math, shiki
// syntax highlighting, and mermaid diagrams, with streaming-aware parsing.
// Streamdown sanitizes raw HTML (rehype-sanitize + rehype-harden) by
// default, so model output cannot inject scripts or event handlers.
export function ChatMarkdown({
  children,
  className,
  components,
}: ChatMarkdownProps) {
  const mermaid = useMermaidPlugin();
  const plugins = useMemo(
    () => (mermaid ? { code, math, mermaid } : { code, math }),
    [mermaid]
  );

  // Typography rhythm comes from the surrounding `.answer-md` block
  // (globals.css), so no spacing utilities here — only width freedom.
  return (
    <Streamdown
      className={cn("max-w-none", className)}
      components={components}
      plugins={plugins}
      controls={{
        table: false,
        code: { copy: true, download: false },
        mermaid: { copy: false, download: false, fullscreen: true, panZoom: true },
      }}
    >
      {normalizeMathDelimiters(children)}
    </Streamdown>
  );
}
