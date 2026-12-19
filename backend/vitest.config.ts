import { defineConfig } from 'vitest/config';

// Fresh tables per run (DECISION #39). Set here, in the main process, so globalSetup and the test workers agree.
const prefix = process.env.TABLE_PREFIX ?? `test${Date.now()}-`;
process.env.TABLE_PREFIX = prefix;
process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8000';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/globalSetup.ts'],
    env: { TABLE_PREFIX: prefix, DYNAMODB_ENDPOINT: process.env.DYNAMODB_ENDPOINT },
    // Integration tests against a real (local) database: never retried, never skipped.
    retry: 0,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
