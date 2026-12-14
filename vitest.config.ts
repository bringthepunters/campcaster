import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
    // Run in the users' timezone so UTC/local date bugs show up in tests.
    env: { TZ: 'Australia/Melbourne' },
  },
})
