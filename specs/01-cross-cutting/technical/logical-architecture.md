---
hyperspec-version: 0.3.1
status: ALIGNED
---

# Logical Architecture

## Context & Goal

Describe the system boundaries and relationships independently of implementation details.

## Functional Requirements

The weather user interacts with the weather app. The browser supplies location only at the user's request; the app obtains location and weather data from Open-Meteo. The separate end-to-end test component exercises the app as a user.

```mermaid
flowchart LR
  User["Weather user"] --> App["Weather app"]
  App --> Geo["Browser geolocation"]
  App --> Provider["Open-Meteo"]
  Tests["End-to-end test component"] --> App
```

The [technical architecture](./technical-architecture.md) details the app, browser geolocation, provider, and their relationships.

## Activable Acceptance Criteria

Each target is a dedicated test function following the [testing contract](./testing-and-feedback-loop.md).

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-logical-boundary-1` | The application requests browser coordinates only after user action and uses the resulting coordinates for weather lookup. | [Architecture unit tests](../../../packages/weather-app/tests/unit/architecture.test.ts) — implemented |
