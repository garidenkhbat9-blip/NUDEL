import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:4317",
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      executablePath: process.env.STUDIO_CHROME || undefined,
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    },
  },
  webServer: { command: "npm run build && npx vite preview --port 4317 --strictPort", port: 4317, reuseExistingServer: true, timeout: 120_000 },
});
