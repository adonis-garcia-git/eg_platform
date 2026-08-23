import React from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  ChatMarkdown,
  normalizeMathDelimiters,
} from "@/components/chat/chat-markdown";

afterEach(cleanup);

describe("normalizeMathDelimiters", () => {
  it("converts \\(...\\) and \\[...\\] to dollar delimiters", () => {
    expect(normalizeMathDelimiters("Ohm's law: \\(V = IR\\)")).toBe(
      "Ohm's law: $V = IR$"
    );
    expect(normalizeMathDelimiters("\\[F = ma\\]")).toBe("$$F = ma$$");
  });

  it("leaves code fences and inline code untouched", () => {
    const fenced = "```tex\n\\(V = IR\\)\n```";
    expect(normalizeMathDelimiters(fenced)).toBe(fenced);
    const inline = "use `\\(x\\)` in LaTeX";
    expect(normalizeMathDelimiters(inline)).toBe(inline);
  });

  it("escapes currency dollars in prose but not inside math", () => {
    expect(normalizeMathDelimiters("costs $5 and $10.99 total")).toBe(
      "costs \\$5 and \\$10.99 total"
    );
    expect(normalizeMathDelimiters("solve \\(5 + x\\) now")).toBe(
      "solve $5 + x$ now"
    );
    expect(normalizeMathDelimiters("$$5 + x$$")).toBe("$$5 + x$$");
    expect(normalizeMathDelimiters("the term $5x + 2$ grows")).toBe(
      "the term $5x + 2$ grows"
    );
  });
});

describe("ChatMarkdown rendering", () => {
  it("renders display and inline math via KaTeX", () => {
    const { container } = render(
      <ChatMarkdown>
        {"The formula $$V = IR$$ and inline \\(F = ma\\) plus $E = mc^2$"}
      </ChatMarkdown>
    );
    const katexNodes = container.querySelectorAll(".katex");
    expect(katexNodes.length).toBeGreaterThanOrEqual(3);
  });

  it("does not treat dollar amounts as math", () => {
    const { container } = render(
      <ChatMarkdown>{"The kit costs $5 and the sensor $10."}</ChatMarkdown>
    );
    expect(container.querySelectorAll(".katex").length).toBe(0);
    expect(container.textContent).toContain("$5 and the sensor $10");
  });

  it("renders fenced code blocks in the code block container", () => {
    const { container } = render(
      <ChatMarkdown>
        {"```python\nprint('hello lab 3')\n```"}
      </ChatMarkdown>
    );
    const block = container.querySelector('[data-language="python"]');
    expect(block).not.toBeNull();
    expect(container.textContent).toContain("print('hello lab 3')");
  });

  it("does not crash on malformed math", () => {
    expect(() =>
      render(<ChatMarkdown>{"$$\\frac{unclosed$$"}</ChatMarkdown>)
    ).not.toThrow();
  });

  it("does not crash on a mermaid fence (malformed or not)", async () => {
    const { container } = render(
      <ChatMarkdown>
        {"Diagram:\n\n```mermaid\ngraph TD;\n  A-->B;\n```\n\nAfter text."}
      </ChatMarkdown>
    );
    // Mermaid renders async; whether it produces an SVG or the caught-error
    // fallback in this environment, surrounding content must stay intact.
    await waitFor(() => {
      expect(container.textContent).toContain("After text.");
    });

    expect(() =>
      render(<ChatMarkdown>{"```mermaid\nnot a diagram %%%\n```"}</ChatMarkdown>)
    ).not.toThrow();
  });
});

describe("ChatMarkdown sanitization (XSS)", () => {
  it("strips <script> tags so injected scripts never execute", async () => {
    (window as unknown as { __pwned?: boolean }).__pwned = false;
    const { container } = render(
      <ChatMarkdown>
        {'Before <script>window.__pwned = true<' + "/script> after"}
      </ChatMarkdown>
    );
    expect(container.querySelector("script")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
    // Give any (wrongly) injected script a tick to run before asserting.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect((window as unknown as { __pwned?: boolean }).__pwned).toBe(false);
  });

  it("strips event handler attributes from raw HTML", () => {
    const { container } = render(
      <ChatMarkdown>
        {'<img src="x" onerror="window.__pwned = true" /> and ' +
          '<div onclick="window.__pwned = true">click</div>'}
      </ChatMarkdown>
    );
    for (const el of Array.from(container.querySelectorAll("*"))) {
      for (const attr of Array.from(el.attributes)) {
        expect(attr.name.toLowerCase().startsWith("on")).toBe(false);
      }
    }
  });

  it("neutralizes javascript: URLs in links", () => {
    const { container } = render(
      <ChatMarkdown>{"[click me](javascript:alert(1))"}</ChatMarkdown>
    );
    for (const a of Array.from(container.querySelectorAll("a"))) {
      const href = a.getAttribute("href") ?? "";
      expect(href.toLowerCase().startsWith("javascript:")).toBe(false);
    }
  });

  it("strips iframes and embedded objects", () => {
    const { container } = render(
      <ChatMarkdown>
        {'<iframe src="https://evil.example"></iframe>' +
          '<object data="https://evil.example"></object>' +
          '<embed src="https://evil.example" />'}
      </ChatMarkdown>
    );
    expect(container.querySelector("iframe, object, embed")).toBeNull();
  });
});
