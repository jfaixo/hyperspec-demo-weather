---
hyperspec-version: 0.3.1
status: ALIGNED
---

# Business Domain Entities

## Context & Goal

Describe the business concepts involved in a current-weather lookup, independently of storage or API representation.

## Functional Requirements

- A **location** identifies the point for which weather is requested. A named lookup identifies it by city and country; browser geolocation supplies coordinates directly. See the [glossary](./glossary.md) for terminology.
- A **current weather result** associates one location with its current temperature and weather state. A named result displays the resolved city and country; a browser-location result uses the current-location label. The [weather-state rules](./spec.md#weather-states) define the localized state, including unknown codes.
- An ambiguous named lookup has multiple candidates and does not produce a chosen location or weather result. The [weather app specification](../../02-components/weather-app/spec.md) defines the user-facing handling.

## Activable Acceptance Criteria

The planned dedicated test follows the [testing contract](../technical/testing-and-feedback-loop.md) and links back to this criterion.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-entities-1` | For both a resolved named location and an explicitly requested browser location, the result associates that location's display identity with its current temperature and localized weather state. | [Weather domain unit tests](../../../packages/weather-app/tests/unit/weather-domain.test.ts) — implemented |
