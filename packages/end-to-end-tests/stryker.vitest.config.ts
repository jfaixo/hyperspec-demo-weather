import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'packages/end-to-end-tests',
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
