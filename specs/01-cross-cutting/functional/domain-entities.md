---
hyperspec-version: 0.3.1
status: DRAFT
---

# Business Domain Entities

## Context & Goal

Describe the business concepts involved in a current-weather lookup, independently of storage or API representation.

## Functional Requirements

- A **location** identifies the point for which weather is requested. A named lookup identifies it by city and country; browser geolocation supplies coordinates directly. See the [glossary](./glossary.md) for terminology.
- A named lookup may produce a set of **candidate locations**. When there is more than one, each candidate remains unresolved until the user selects it; the candidate set is not itself a selected location or a weather result. The selected candidate's coordinates identify the location used for the subsequent weather request.
- A **current weather result** associates one location with its current temperature and weather state. A named result displays the resolved city and country; a browser-location result uses the current-location label. The [weather-state rules](./spec.md#weather-states) define the localized state, including unknown codes.
- An ambiguous named lookup has multiple candidates and does not produce a selected location or weather result until the user chooses one. The [weather app specification](../../02-components/weather-app/spec.md) defines the candidate selector, refresh behavior and weather request after selection.

## Activable Acceptance Criteria

The planned dedicated test follows the [testing contract](../technical/testing-and-feedback-loop.md) and links back to this criterion.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-entities-1` | For both a resolved named location and an explicitly requested browser location, the result associates that location's display identity with its current temperature and localized weather state. | [Weather domain unit tests](../../../packages/weather-app/tests/unit/weather-domain.test.ts) — implemented |
