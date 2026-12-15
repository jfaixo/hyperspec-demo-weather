---
hyperspec-version: 0.3.1
status: DRAFT
---

# Weather Glossary

## Context & Goal

Define terms shared by the weather app and its tests.

## Functional Requirements

- **Location**: a point identified either by a city and country resolved to coordinates or by browser geolocation coordinates.
- **Candidate location**: a geocoding match offered as one of the possible locations for a named lookup. A candidate is not the selected location until the user chooses it.
- **Selected location**: the location chosen by the user from multiple candidates, or the sole location resolved by a named lookup, whose coordinates are used to request weather.
- **Current temperature**: the provider's current `temperature_2m`, not a forecast or daily aggregate.
- **Weather state**: the localized meaning of the provider's current WMO weather code, interpreted using the [weather-state rules](./spec.md#weather-states).
- **Ambiguity**: a valid city and country lookup returns more than one geocoding candidate. Each candidate is offered for explicit user selection; no weather result exists until one is selected. Ambiguity in resolving the country input to multiple country codes is a separate input error, not a candidate-location list.

Current values are modeled estimates, not necessarily observations. The [business domain entities](./domain-entities.md) describe how these concepts relate.

## Activable Acceptance Criteria

The planned dedicated test follows the [testing contract](../technical/testing-and-feedback-loop.md) and links back to this criterion.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-glossary-1` | When current and forecast or daily aggregate temperatures differ, the displayed temperature is derived from the provider's current `temperature_2m`. | [Weather domain unit tests](../../../packages/weather-app/tests/unit/weather-domain.test.ts) — implemented |
