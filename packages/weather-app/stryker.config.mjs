export default {
  plugins: ['@stryker-mutator/vitest-runner', '@stryker-mutator/typescript-checker'],
  mutate: ['packages/weather-app/src/**/*.ts'],
  testRunner: 'vitest',
  vitest: {
    configFile: 'packages/weather-app/vitest.config.ts',
    dir: 'packages/weather-app',
    related: false,
  },
  checkers: ['typescript'],
  tsconfigFile: 'packages/weather-app/tsconfig.json',
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: {
    fileName: 'packages/weather-app/reports/mutation/index.html',
  },
  jsonReporter: {
    fileName: 'packages/weather-app/reports/mutation/mutation.json',
  },
  typescriptChecker: { prioritizePerformanceOverAccuracy: false },
  thresholds: {
    high: 100,
    low: 100,
    break: 100,
  },
};
