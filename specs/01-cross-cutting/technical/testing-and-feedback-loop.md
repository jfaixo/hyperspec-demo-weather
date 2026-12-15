---
hyperspec-version: 0.3.1
status: ALIGNED
---

# Testing and Feedback Loop

## Context & Goal

Specify reproducible unit, integration and end-to-end validation, traceability, completeness measurement, and reports.

## Functional Requirements

- Run `pnpm test:unit`, `pnpm test:coverage`, `pnpm test:mutation`, `pnpm test:e2e`, then `pnpm test:report` from the workspace root. Run the report target even when a measurement misses its threshold, provided its output exists. Commands and component boundaries are defined in [repository housekeeping](./repository-housekeeping.md). `pnpm build` and `pnpm dev` build and serve the app.
- Use Vitest for unit and integration tests. Unit-test every module of every component entirely, including the end-to-end component's reusable modules. Include boundary, success and failure cases. Integration tests exercise Astro route handlers and their adapters together with deterministic provider stubs; they are part of `test:unit`.
- Use Playwright for browser journeys. Start a locally built or development Astro server with API routes enabled and a deterministic Open-Meteo stub; do not rely on live external service data, network access or browser permission prompts. Simulate granted, denied and unavailable geolocation.
- Each AAC has exactly one dedicated test function, prefixed with its lowercase ID with hyphens converted to underscores. A test may parameterize the examples of that one AAC, but must not claim another AAC. Each AAC row links to its test file and records its implementation status. Each test function includes a comment linking back to the AAC's specification and ID. Planned links point to future files until implemented. Every AAC is covered by a unit or end-to-end test; a dedicated end-to-end test for each feature journey is additional when its AACs are unit-tested. A journey test may itself be the dedicated test for exactly one journey AAC.
- Run separate coverage and mutation targets over all first-party executable TypeScript modules in both components, including route handlers, client logic, and test-component reusable logic. Exclude generated code, type-only declarations, configuration and test files from the measured source denominator; never exclude executable modules merely to raise scores. Record measured and excluded paths and reasons in reports.
- Target 100% statement, branch, function and line coverage, and 100% killed mutants. Coverage is covered items divided by total instrumented items for each metric; show both totals and per-file results. Mutation score is killed divided by all valid mutants: killed, survived, timed out and no-coverage mutants; compile-error mutants are invalid and separately reported. Count timeouts and no-coverage as not killed; never silently treat them as killed. The target remains 100%; reviewed equivalent mutants are reported individually with justification and remain visible in the denominator until an explicit project policy changes it.
- Use Vitest's coverage output and Stryker's JSON output as inputs. `pnpm test:report` produces `reports/quality/index.html` with aggregate and per-component coverage and mutation totals, per-file details, surviving/timeout/no-coverage mutants and links to the underlying reports; also produce `reports/quality/summary.json` with a version, timestamp, component and overall metrics, raw numerators/denominators, excluded paths with reasons, and mutant outcomes. The JSON is compact and agent-readable. The aggregation must fail on missing, stale or incompatible inputs rather than claim success; coverage and mutation runs must carry the same fingerprint of measured source contents and configuration, including uncommitted changes.
- Fail the relevant command on failing tests, missing measurement, a metric below target, or report aggregation failure. A known equivalent mutant is a visible unmet target, not an automatic waiver. Keep the report available on a target failure to aid diagnosis.

## Technical Design

Run unit and route integration tests in a deterministic Node environment, with browser behavior tested through suitable DOM or browser fixtures. Keep test data and provider responses under component test ownership. Execute end-to-end tests as specified by the [end-to-end component](../../02-components/end-to-end-tests/spec.md). Separate Stryker's mutation run from coverage so each target is independently runnable.

## Activable Acceptance Criteria

Targets are planned dedicated test functions following the traceability contract above.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-quality-report-1` | Valid matching-revision coverage and mutation inputs produce HTML and JSON with component, overall, raw metric and mutant details. | [Quality report unit tests](../../../packages/weather-app/tests/unit/quality-report.test.ts) — implemented |
| `aac-quality-report-2` | Missing, stale or incompatible measurement inputs make aggregation fail without reporting success. | [Quality report unit tests](../../../packages/weather-app/tests/unit/quality-report.test.ts) — implemented |
| `aac-quality-report-3` | Survived, timed-out, no-coverage and documented equivalent mutants remain visible and reduce the killed-mutant score. | [Quality report unit tests](../../../packages/weather-app/tests/unit/quality-report.test.ts) — implemented |
