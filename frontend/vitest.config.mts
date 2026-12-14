import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests of the website (node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md).
// Run them with `npm test`. They never reach the real API: each test answers fetch itself.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    environment: "jsdom",
    include: ["__tests__/**/*.test.{ts,tsx}"],
    setupFiles: ["__tests__/setup.ts"],
    // Days and times are checked in one time zone, whatever the computer uses
    env: { TZ: "Europe/Istanbul", NEXT_PUBLIC_API_URL: "http://api.test/api", NEXT_PUBLIC_USE_MOCK: "false" },
  },
});
