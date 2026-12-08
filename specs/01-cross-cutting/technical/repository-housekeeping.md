---
hyperspec-version: 0.3.1
status: ALIGNED
---

# Repository Housekeeping

## Context & Goal

Define the pnpm workspace, component boundaries and branching strategy.

## Functional Requirements

The root is a pnpm workspace with `packages/weather-app/` for the Astro app and `packages/end-to-end-tests/` for Playwright. Each TypeScript component lives under `packages/<component>/`, owns its manifest and tests, and is included in the root workspace. Root scripts are the public entry points:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Run the weather app locally, including Astro API routes. |
| `pnpm build` | Build workspace components as applicable, including the app. |
| `pnpm test:unit` | Run component Vitest unit tests. |
| `pnpm test:e2e` | Run the Playwright journeys against a locally served app. |
| `pnpm test:coverage` | Run unit tests with coverage measurement. |
| `pnpm test:mutation` | Run Stryker mutation testing separately. |
| `pnpm test:report` | Aggregate the existing coverage and mutation results into both specified report formats; fail if inputs are missing. |

Testing details and output locations are defined in the [testing contract](./testing-and-feedback-loop.md).

### Branching strategy

Use `main` as the integration branch. Make changes on short-lived `feature/<topic>` or `fix/<topic>` branches based on `main`; integrate through reviewed pull requests after the relevant validation passes. Avoid direct commits to `main`. Release and deployment branching are outside this baseline. This is a provisional repository convention pending maintainer confirmation.

## Activable Acceptance Criteria

Targets are planned dedicated test functions following the [testing contract](./testing-and-feedback-loop.md).

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-workspace-1` | The root workspace includes the two separate TypeScript component packages and exposes every listed script. | [Workspace unit tests](../../../packages/weather-app/tests/unit/workspace.test.ts) — planned |
