import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next.js sets "jsx": "preserve" in tsconfig; vitest (vite 8 / oxc) must
  // compile TSX itself with the automatic runtime.
  oxc: {
    jsx: {
      runtime: "automatic",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
    },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}", "lib/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
  },
});
