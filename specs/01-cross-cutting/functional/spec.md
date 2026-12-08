---
hyperspec-version: 0.3.1
status: DRAFT
---

# Weather Domain

## Context & Goal

Define current weather terminology, weather-state interpretation, and the feature-to-journey map shared by the app and its tests.

## Functional Requirements

- A **location** is a point identified either by a city and country resolved to coordinates or by browser geolocation coordinates.
- **Current temperature** is the provider's current `temperature_2m`, not a forecast or daily aggregate. **Weather state** is the localized meaning of the provider's current WMO weather code. Current values are modeled estimates, not necessarily observations.
- **Ambiguity** means a named lookup returns more than one candidate. Do not silently choose a candidate.
- Features and their dedicated end-to-end journeys are: [manual lookup](../../02-components/end-to-end-tests/spec.md), [geolocation and denied-permission fallback](../../02-components/end-to-end-tests/spec.md), [unit selection](../../02-components/end-to-end-tests/spec.md), and [language selection](../../02-components/end-to-end-tests/spec.md).

### Weather states

Map every code in the following table to its corresponding localized label. Any missing, non-integer, or unlisted code maps to the localized unknown state rather than a guessed condition.

| WMO codes | English | French |
| --- | --- | --- |
| 0 | Clear | Dégagé |
| 1, 2, 3 | Cloudy | Nuageux |
| 45, 48 | Fog | Brouillard |
| 51, 53, 55, 56, 57 | Drizzle | Bruine |
| 61, 63, 65, 66, 67 | Rain | Pluie |
| 71, 73, 75, 77 | Snow | Neige |
| 80, 81, 82 | Rain showers | Averses de pluie |
| 85, 86 | Snow showers | Averses de neige |
| 95, 96, 99 | Thunderstorm | Orage |
| Other or missing | Unknown weather | État météo inconnu |

## Activable Acceptance Criteria

Each planned target is a separate dedicated test function in the linked future file; its name begins with the criterion ID with hyphens replaced by underscores. Test functions link back to this specification as required by the [testing contract](../technical/testing-and-feedback-loop.md).

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-domain-1` | Every listed code yields its table label in both supported languages. | [Weather domain unit tests](../../../packages/weather-app/tests/unit/weather-domain.test.ts) — planned |
| `aac-weather-domain-2` | Missing, non-integer and unlisted codes yield the localized unknown state. | [Weather domain unit tests](../../../packages/weather-app/tests/unit/weather-domain.test.ts) — planned |
