---
hyperspec-version: 0.3.1
status: DRAFT
---

# End-to-End Test Component

## Context & Goal

Exercise every user-facing weather-app feature through its own Playwright journey in the separate `packages/end-to-end-tests/` TypeScript component.

## Functional Requirements

Run `pnpm test:e2e` at the root. Start the Astro app with its API routes and a local HTTP provider stub exposing the Open-Meteo paths and deterministic fixtures. Configure the app's server-side provider base URLs to target that stub for the test process; the normal configuration targets Open-Meteo. Never accept provider base URLs from browser requests. Start and stop both processes as part of the test runner and block external provider calls during tests. Run in an isolated browser context with controlled locale, permissions, geolocation and fresh page state; no live provider dependency is permitted. Unit-test reusable test-component modules under the shared [testing contract](../../01-cross-cutting/technical/testing-and-feedback-loop.md).

Each row below is one dedicated Playwright test function and one AAC. Each function name begins with its criterion ID converted to underscores and contains a comment pointing back to this specification and ID. Separate feature journeys remain separate test functions even where fixtures are shared. The [app specification](../weather-app/spec.md) defines detailed behaviors and error cases, and its AAC tests remain distinct.

## Activable Acceptance Criteria

| Criterion ID | Dedicated user journey | Target test / status |
| --- | --- | --- |
| `aac-weather-journey-1` | Enter a city and country, submit, and see the resolved place, current Celsius temperature and weather state. | [Weather journey tests](../../../packages/end-to-end-tests/tests/weather-journeys.spec.ts) — implemented |
| `aac-weather-journey-2` | Grant geolocation after choosing the location action and see current weather for the supplied coordinates. | [Weather journey tests](../../../packages/end-to-end-tests/tests/weather-journeys.spec.ts) — implemented |
| `aac-weather-journey-3` | Deny geolocation, see the error, enter a city and country, and see the manually located weather. | [Weather journey tests](../../../packages/end-to-end-tests/tests/weather-journeys.spec.ts) — implemented |
| `aac-weather-journey-4` | Obtain a weather result, select Fahrenheit using the top-right control, and see the converted temperature. | [Weather journey tests](../../../packages/end-to-end-tests/tests/weather-journeys.spec.ts) — implemented |
| `aac-weather-journey-5` | Select French, perform a manual search, and see French controls and weather-state text. | [Weather journey tests](../../../packages/end-to-end-tests/tests/weather-journeys.spec.ts) — implemented |
| `aac-weather-journey-6` | Submit a city and country with multiple matches, choose the intended candidate from the localized drop-down, and see weather for the selected location. | [Weather journey tests](../../../packages/end-to-end-tests/tests/weather-journeys.spec.ts) — implemented |
