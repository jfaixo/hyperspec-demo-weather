---
hyperspec-version: 0.3.1
status: DRAFT
---

# Technical Architecture

## Context & Goal

Specify the system-level relationships between the Astro application, browser geolocation, and the external provider. The diagram details the **Weather app**, **Browser geolocation**, and **Open-Meteo** logical components in the [logical architecture](./logical-architecture.md).

## Functional Requirements

All application and test code is TypeScript. Astro renders the single page and provides server API routes; client-side interactivity handles location permission, forms, language and units. The browser calls the app's same-origin routes, not Open-Meteo directly. No coordinates are sent to the server until the user submits a manual lookup or requests and grants geolocation.

```mermaid
flowchart LR
  subgraph App["Weather app"]
    Page["Astro page and browser interactions"] --> Routes["Astro API routes"]
  end
  Page --> Geo["Browser geolocation"]
  Routes --> Provider["Open-Meteo"]
```

## Technical Design

The [weather app specification](../../02-components/weather-app/spec.md#application-api) owns the application API contracts and provider integration details.

## Activable Acceptance Criteria

The planned dedicated test follows the [testing contract](./testing-and-feedback-loop.md) and links back to this criterion.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-technical-boundary-1` | Browser weather and location lookups use the app's same-origin routes rather than calling Open-Meteo directly. | [Architecture unit tests](../../../packages/weather-app/tests/unit/architecture.test.ts) — planned |
