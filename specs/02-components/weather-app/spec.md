---
hyperspec-version: 0.3.1
status: DRAFT
---

# Weather App

## Context & Goal

Give a weather user a single-page Astro experience for looking up current temperature and weather state by city and country or browser location. The [weather domain](../../01-cross-cutting/functional/spec.md) defines terminology and state labels; the [technical architecture](../../01-cross-cutting/technical/technical-architecture.md) defines API contracts.

## Functional Requirements

### Location and weather

- Initially show an empty weather result, manual city and country fields, a submit button, and a “use my location” action. Do not request geolocation or weather automatically.
- Trim manual values and require a city of at least two Unicode characters and a nonempty country, with no commas in either field. Accept country names in English or French and ISO alpha-2 codes as specified by the location route. Submit both values and the selected language to the location route, then use its single result's coordinates to request current weather. Show its returned city and country along with temperature and localized weather state. An unrecognized country receives a localized input error.
- If no location matches, show a localized not-found error. If multiple matches are returned, show a localized ambiguity error and ask the user to refine the city or country; do not choose a candidate or request its weather. Invalid input is reported before making a request. Manual input remains editable for retry.
- The location action explicitly invokes browser geolocation. On success, request weather using the provided coordinates and identify the result as “Current location” or “Position actuelle”. On permission denial, show a localized denial message and keep manual input available for fallback. On unavailability, timeout, or unsupported geolocation, show a localized error and keep manual input available. Request coordinates with a finite 10-second timeout.
- During lookup, show localized loading feedback. On a network, route or provider failure, show a localized error and allow retry. Do not display a stale weather result as if it were the result of a failed or newer request. Only the most recently initiated lookup may update the result, loading or error state, including when asynchronous responses arrive out of order.
- Show the finite temperature to one decimal place with `°C` or `°F` and the domain's localized weather state. Preserve the unrounded Celsius value for conversion; compute Fahrenheit as `C × 9 / 5 + 32` and round only for display. A missing or unrecognized weather code displays the localized unknown state.

### Units and language

- Place a units button in the top-right corner. It allows selection of Celsius or Fahrenheit and visibly indicates the active choice. Default to Celsius. Changing units immediately updates an existing result without another weather request; selection also applies to later results.
- Provide an English/French language selector. Default to English. A change immediately updates all visible application labels, controls, errors, loading feedback and weather-state labels; future location requests use the selected language. Provider-supplied place names may remain in their returned language until a new lookup.
- Unit and language selections last for the current page session only; a reload restores English and Celsius. No account or preference persistence is required.

## UI / Visual Layout

Keep the unit selector at the top-right at desktop and narrow viewport widths; place the language selector in the header without obscuring it. Place the city/country form and location action before the weather result and feedback. Keep all controls usable without horizontal scrolling. Provide visible labels, keyboard operation, an accessible name and active state for selectors, and announce loading, errors and results to assistive technology. Errors explain the action the user can take without exposing provider diagnostics.

## Activable Acceptance Criteria

Each planned target is a separate dedicated test function in the linked future file, named with its ID converted to underscores. Tests link back to this specification and criterion as specified by the [testing contract](../../01-cross-cutting/technical/testing-and-feedback-loop.md). The [journey specification](../end-to-end-tests/spec.md) adds dedicated browser tests.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-app-1` | The initial page has empty weather, editable manual inputs, a location action, English selected and Celsius selected, without automatic lookup or permission request. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-2` | A valid manual lookup resolves trimmed city and country and shows the returned place, temperature and localized weather state. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-3` | Empty country, short or empty city, or commas show input error without a lookup and permit correction. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-4` | A not-found location displays a localized error and preserves editable inputs. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-5` | Ambiguous location displays a localized refinement error without a weather request or silently selected candidate. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-6` | An explicit location action with granted coordinates requests weather and labels the result as the current location. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-7` | Denied geolocation displays a localized denial and permits a successful manual lookup. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-8` | Unsupported, unavailable or timed-out geolocation displays a localized error and leaves manual lookup usable. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-9` | Lookup displays loading, and a network, route or provider failure displays localized retryable feedback without a stale result. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-10` | An older lookup completing after a newer lookup cannot change the newer result, loading state or error. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-11` | Changing units updates a displayed value from unrounded Celsius to one decimal Fahrenheit and back without another weather request, and applies to subsequent results. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-12` | Switching language updates visible controls, feedback and weather state immediately and uses the selected language for later location searches. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-13` | Reload resets unit and language preferences to Celsius and English. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-14` | A missing or unknown weather code displays the localized unknown state alongside a valid temperature. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — planned |
| `aac-weather-app-15` | At narrow and desktop widths the top-right unit selector and other labeled controls remain keyboard-operable without horizontal scrolling, with feedback announced. | [Weather UI browser tests](../../../packages/end-to-end-tests/tests/weather-ui.spec.ts) — planned |
