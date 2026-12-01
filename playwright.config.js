// Smoke test: opens the app at phone size and walks the main flows. Run with `npm test`.
// Locally it uses the Microsoft Edge already installed on Windows (no browser download);
// on GitHub Actions it uses Playwright's Chromium.
const { defineConfig } = require('@playwright/test');

const PORT = 4173;

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',   // test the files on disk, not a cached copy
    channel: process.env.CI ? undefined : 'msedge',
  },
  webServer: {
    command: `node tests/serve.js ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
});
