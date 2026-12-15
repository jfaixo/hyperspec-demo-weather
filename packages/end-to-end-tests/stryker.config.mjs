export default {
  plugins: ['@stryker-mutator/vitest-runner', '@stryker-mutator/typescript-checker'],
  mutate: ['packages/end-to-end-tests/src/**/*.ts'],
  testRunner: 'vitest',
  vitest: {
    configFile: 'packages/end-to-end-tests/stryker.vitest.config.ts',
    dir: 'packages/end-to-end-tests',
    related: false,
  },
  checkers: ['typescript'],
  tsconfigFile: 'packages/end-to-end-tests/tsconfig.json',
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: {
    fileName: 'packages/end-to-end-tests/reports/mutation/index.html',
  },
  jsonReporter: {
    fileName: 'packages/end-to-end-tests/reports/mutation/mutation.json',
  },
  typescriptChecker: { prioritizePerformanceOverAccuracy: false },
  thresholds: {
    high: 100,
    low: 100,
    break: 100,
  },
};
