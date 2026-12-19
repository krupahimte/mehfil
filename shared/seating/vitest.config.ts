import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // The solver is deterministic; tests are not retried and none are skipped.
    retry: 0,
    testTimeout: 30_000,
  },
});
