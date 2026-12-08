---
hyperspec-version: 0.3.1
status: ALIGNED
---

# Weather Glossary

## Context & Goal

Define terms shared by the weather app and its tests.

## Functional Requirements

- **Location**: a point identified either by a city and country resolved to coordinates or by browser geolocation coordinates.
- **Current temperature**: the provider's current `temperature_2m`, not a forecast or daily aggregate.
- **Weather state**: the localized meaning of the provider's current WMO weather code, interpreted using the [weather-state rules](./spec.md#weather-states).
- **Ambiguity**: a named lookup returns more than one candidate; no candidate is silently chosen.

Current values are modeled estimates, not necessarily observations. The [business domain entities](./domain-entities.md) describe how these concepts relate.

## Activable Acceptance Criteria

The planned dedicated test follows the [testing contract](../technical/testing-and-feedback-loop.md) and links back to this criterion.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-glossary-1` | When current and forecast or daily aggregate temperatures differ, the displayed temperature is derived from the provider's current `temperature_2m`. | [Weather domain unit tests](../../../packages/weather-app/tests/unit/weather-domain.test.ts) — implemented |
