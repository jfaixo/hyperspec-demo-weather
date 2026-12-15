---
hyperspec-version: 0.3.1
status: DRAFT
---

# Weather App

## Context & Goal

Give a weather user a single-page Astro experience for looking up current temperature and weather state by city and country or browser location. The [weather domain](../../01-cross-cutting/functional/spec.md) defines terminology and state labels; the [technical architecture](../../01-cross-cutting/technical/technical-architecture.md) defines system-level relationships, and the application API is specified below.

## Functional Requirements

### Location and weather

- Initially show an empty weather result, manual city and country fields, a submit button, and a “use my location” action. Do not request geolocation or weather automatically.
- Trim manual values and require a city of at least two Unicode characters and a nonempty country, with no commas in either field. Accept country names in English or French and ISO alpha-2 codes as specified by the location route. Submit both values and the selected language to the location route, then use the coordinates from its sole `locations` entry to request current weather. Show its returned city and country along with temperature and localized weather state. An unrecognized country receives a localized input error.
- If no location matches, show a localized not-found error. A successful named lookup returns one or more location candidates: for one candidate, request its weather as before; for multiple candidates, clear any prior weather result and show every candidate in an accessible French/English selector without requesting weather or choosing one automatically. Selecting a candidate requests weather for its coordinates and displays its returned city and country with the weather result. Keep manual input editable.
- While the candidate selector is shown, editing either input immediately invalidates its current options and selection. For valid current inputs, refresh the candidate options from a new location lookup; a client may debounce these requests, but only the latest input/request may update the options or feedback. Do not automatically choose a candidate or request weather during this refresh, even if it returns one candidate. Invalid current inputs make no refresh request and leave no stale options selectable.
- The location action explicitly invokes browser geolocation. On success, request weather using the provided coordinates and identify the result as “Current location” or “Position actuelle”. On permission denial, show a localized denial message and keep manual input available for fallback. On unavailability, timeout, or unsupported geolocation, show a localized error and keep manual input available. Request coordinates with a finite 10-second timeout.
- During lookup, show localized loading feedback. On a network, route or provider failure, show a localized error and allow retry. Do not display a stale weather result as if it were the result of a failed or newer request. Only the most recently initiated lookup may update the result, loading or error state, including when asynchronous responses arrive out of order.
- Show the finite temperature to one decimal place with `°C` or `°F` and the domain's localized weather state. Preserve the unrounded Celsius value for conversion; compute Fahrenheit as `C × 9 / 5 + 32` and round only for display. A missing or unrecognized weather code displays the localized unknown state.

### Units and language

- Place a units button in the top-right corner. It allows selection of Celsius or Fahrenheit and visibly indicates the active choice. Default to Celsius. Changing units immediately updates an existing result without another weather request; selection also applies to later results.
- Provide an English/French language selector. Default to English. A change immediately updates all visible application labels, controls, errors, loading feedback and weather-state labels; future location requests use the selected language. Provider-supplied place names may remain in their returned language until a new lookup.
- Unit and language selections last for the current page session only; a reload restores English and Celsius. No account or preference persistence is required.

## Technical Design

### Application API

Both routes return JSON with `Content-Type: application/json`. Query parameters occur exactly once; reject missing, repeated, malformed or unsupported parameters with HTTP 400. Each error is `{ "error": { "code": "..." } }`; the client localizes codes rather than showing upstream messages. Never return credentials or upstream diagnostic bodies.

| Route | Request | Success HTTP 200 | Other responses |
| --- | --- | --- | --- |
| `GET /api/locations` | `city` and `country`: trimmed nonempty text; city has at least two Unicode characters; neither contains a comma. Country is an ISO 3166-1 alpha-2 code or an English or French country name. `language`: `en` or `fr`. | `{ "locations": [{ "name": string, "admin1": string or null, "country": string, "countryCode": string, "latitude": number, "longitude": number }] }` with one or more entries | 400 `invalid_request`; 404 `location_not_found`; 409 `ambiguous_location`; 502 `provider_failure` |
| `GET /api/weather` | `latitude` and `longitude`: finite decimal numbers in ranges −90 to 90 and −180 to 180 inclusive. | `{ "temperatureCelsius": number, "weatherCode": integer or null }` | 400 `invalid_request`; 502 `provider_failure` |

Resolve country input case- and diacritic-insensitively against a version-pinned ISO alpha-2 country list and English and French CLDR country names. Unknown country input is `invalid_request`; an input matching multiple country codes remains `ambiguous_location` and does not call the geocoding provider. Geocoding uses [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api) `https://geocoding-api.open-meteo.com/v1/search` with `name` set to the city, `countryCode` to the resolved code, `language` to the selected language, and `count=100` (the provider's maximum supported count). The provider applies case- and diacritic-insensitive city matching (two characters exact, longer names prefix matching); the explicit country code avoids its country/admin qualifier ambiguity. Missing or empty `results` means not found. Return every result in the provider response, preserving provider order and without application ranking or truncation. One or more valid results return HTTP 200 in `locations`; multiple results are candidates for explicit user selection. A valid result has nonempty name and country, a matching `country_code`, finite in-range coordinates, and an `admin1` that is absent or a string; return `admin1` as null when absent. Treat malformed results as provider failure rather than silently dropping candidates.

The candidate array contains every result returned for the requested provider count; the application does not discard or rank results. Candidate identity fields are `name`, optional administrative area (`admin1`), `country`, and coordinates. The UI labels each option with its name, administrative area when present, and country; append latitude and longitude when needed to distinguish otherwise identical labels. The client may use coordinates as the candidate's stable identity.

Weather lookup uses [Open-Meteo weather](https://open-meteo.com/en/docs) `https://api.open-meteo.com/v1/forecast` with `latitude`, `longitude`, `current=temperature_2m,weather_code`, and `temperature_unit=celsius`. Validate the current temperature as finite; absent or invalid temperature is a provider failure. Preserve a valid integer weather code, or return null if it is missing or invalid; the domain mapping handles unknown integers. Provider non-success, timeout, network failure or invalid JSON is a 502, not a successful empty result. Apply a finite 10-second timeout per provider request. Provider limits, attribution, commercial licensing and availability remain subject to the provider's current terms; product use must confirm suitability.

No persistent storage is required. Do not log precise coordinates or retain them beyond the active request and page session.

## UI / Visual Layout

Keep the unit selector at the top-right at desktop and narrow viewport widths; place the language selector in the header without obscuring it. Place the city/country form and location action before the weather result and feedback. Keep all controls usable without horizontal scrolling. Provide visible labels, keyboard operation, an accessible name and active state for selectors, and announce loading, candidate-list updates, errors and results to assistive technology. The candidate control is a labeled, keyboard-operable French/English drop-down; announce its updated choices and count. Errors explain the action the user can take without exposing provider diagnostics.

## Activable Acceptance Criteria

Each planned target is a separate dedicated test function in the linked future file, named with its ID converted to underscores. Tests link back to this specification and criterion as specified by the [testing contract](../../01-cross-cutting/technical/testing-and-feedback-loop.md). API criterion tests stub provider calls. The [journey specification](../end-to-end-tests/spec.md) adds dedicated browser tests.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-app-1` | The initial page has empty weather, editable manual inputs, a location action, English selected and Celsius selected, without automatic lookup or permission request. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-2` | A valid manual lookup resolves trimmed city and country and shows the returned place, temperature and localized weather state. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-3` | Empty country, short or empty city, or commas show input error without a lookup and permit correction. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-4` | A not-found location displays a localized error and preserves editable inputs. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-5` | A lookup with multiple location matches shows every candidate in a labeled, keyboard-operable French/English drop-down with distinguishing place details, announces candidate updates, and requests no weather until the user selects one; editing inputs refreshes or invalidates the options without stale choices, and selecting a candidate retrieves and displays its weather. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-6` | An explicit location action with granted coordinates requests weather and labels the result as the current location. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-7` | Denied geolocation displays a localized denial and permits a successful manual lookup. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-8` | Unsupported, unavailable or timed-out geolocation displays a localized error and leaves manual lookup usable. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-9` | Lookup displays loading, and a network, route or provider failure displays localized retryable feedback without a stale result. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-10` | An older lookup completing after a newer lookup cannot change the newer result, loading state or error. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-11` | Changing units updates a displayed value from unrounded Celsius to one decimal Fahrenheit and back without another weather request, and applies to subsequent results. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-12` | Switching language updates visible controls, feedback and weather state immediately and uses the selected language for later location searches. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-13` | Reload resets unit and language preferences to Celsius and English. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-14` | A missing or unknown weather code displays the localized unknown state alongside a valid temperature. | [Weather app unit tests](../../../packages/weather-app/tests/unit/weather-app.test.ts) — implemented |
| `aac-weather-app-15` | At narrow and desktop widths the top-right unit selector and other labeled controls remain keyboard-operable without horizontal scrolling, with feedback announced. | [Weather UI browser tests](../../../packages/end-to-end-tests/tests/weather-ui.spec.ts) — implemented |
| `aac-weather-api-1` | Valid city, country name or ISO code and language return the resolved location in a one-entry `locations` array and send the documented geocoding parameters with the resolved country code. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-2` | An empty geocoding result returns 404 `location_not_found`. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-3` | Multiple valid geocoding results return HTTP 200 with every candidate in provider order in `locations`, including distinguishing fields and coordinates; none is silently discarded or selected. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-4` | Invalid, unknown-country, missing, repeated or unsupported location parameters return 400 without calling the provider. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-5` | Valid boundary and interior coordinates return finite Celsius temperature and weather code from the documented current-weather request. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-6` | Missing, repeated, non-finite, malformed or out-of-range coordinates return 400 without calling the provider. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-7` | A missing or invalid weather code returns null while a valid temperature remains usable. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-8` | Provider errors, timeouts, invalid JSON, malformed location data or invalid temperature return 502 `provider_failure` without leaking upstream details. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
| `aac-weather-api-9` | A country input matching multiple country codes returns 409 `ambiguous_location` without calling the provider. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — implemented |
