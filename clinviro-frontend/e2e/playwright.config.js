const {defineConfig} = require('playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  snapshotPathTemplate: './expected/{testFileName}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60000,
  expect: {timeout: 10000},
  reporter: [['list'], ['html', {open: 'never'}]],
  use: {
    baseURL: 'http://clinviro.test',
    viewport: {width: 1280, height: 1000},
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    screenshot: 'only-on-failure',
    trace: 'off'
  }
});
