---
hyperspec-version: 0.3.1
status: DRAFT
---

# Technical Architecture

## Context & Goal

Specify the Astro application, server API routes, and external integrations. The diagram details the **Weather app**, **Browser geolocation**, and **Open-Meteo** logical components in the [logical architecture](./logical-architecture.md).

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

### Application API

Both routes return JSON with `Content-Type: application/json`. Query parameters occur exactly once; reject missing, repeated, malformed or unsupported parameters with HTTP 400. Each error is `{ "error": { "code": "..." } }`; the client localizes codes rather than showing upstream messages. Never return credentials or upstream diagnostic bodies.

| Route | Request | Success HTTP 200 | Other responses |
| --- | --- | --- | --- |
| `GET /api/locations` | `city` and `country`: trimmed nonempty text; city has at least two Unicode characters; neither contains a comma. Country is an ISO 3166-1 alpha-2 code or an English or French country name. `language`: `en` or `fr`. | `{ "location": { "name": string, "country": string, "latitude": number, "longitude": number } }` | 400 `invalid_request`; 404 `location_not_found`; 409 `ambiguous_location`; 502 `provider_failure` |
| `GET /api/weather` | `latitude` and `longitude`: finite decimal numbers in ranges −90 to 90 and −180 to 180 inclusive. | `{ "temperatureCelsius": number, "weatherCode": integer or null }` | 400 `invalid_request`; 502 `provider_failure` |

Resolve country input case- and diacritic-insensitively against a version-pinned ISO alpha-2 country list and English and French CLDR country names. Unknown country input is `invalid_request`; an input matching multiple country codes is `ambiguous_location`. Geocoding uses [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api) `https://geocoding-api.open-meteo.com/v1/search` with `name` set to the city, `countryCode` to the resolved code, `language` to the selected language, and `count=2`. The provider applies case- and diacritic-insensitive city matching (two characters exact, longer names prefix matching); the explicit country code avoids its country/admin qualifier ambiguity. Zero results means not found; two results means ambiguous; exactly one valid result supplies coordinates and display names. A valid result has nonempty name and country, matching `country_code`, and finite in-range coordinates. Treat malformed results as provider failure rather than silently dropping candidates. With `count=2`, two candidates suffice to detect ambiguity. Missing `results` is the provider's empty-result form.

Weather lookup uses [Open-Meteo weather](https://open-meteo.com/en/docs) `https://api.open-meteo.com/v1/forecast` with `latitude`, `longitude`, `current=temperature_2m,weather_code`, and `temperature_unit=celsius`. Validate the current temperature as finite; absent or invalid temperature is a provider failure. Preserve a valid integer weather code, or return null if it is missing or invalid; the domain mapping handles unknown integers. Provider non-success, timeout, network failure or invalid JSON is a 502, not a successful empty result. Apply a finite 10-second timeout per provider request. Provider limits, attribution, commercial licensing and availability remain subject to the provider's current terms; product use must confirm suitability.

No persistent storage is required. Do not log precise coordinates or retain them beyond the active request and page session.

## Activable Acceptance Criteria

Targets are planned dedicated test functions following the [testing contract](./testing-and-feedback-loop.md); provider calls are stubbed.

| Criterion ID | Description | Target test / status |
| --- | --- | --- |
| `aac-weather-api-1` | Valid city, country name or ISO code and language return the single resolved location and send the documented geocoding parameters with the resolved country code. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-2` | An empty geocoding result returns 404 `location_not_found`. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-3` | Two geocoding results return 409 `ambiguous_location`, with no chosen location. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-4` | Invalid, unknown-country, missing, repeated or unsupported location parameters return 400 without calling the provider. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-5` | Valid boundary and interior coordinates return finite Celsius temperature and weather code from the documented current-weather request. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-6` | Missing, repeated, non-finite, malformed or out-of-range coordinates return 400 without calling the provider. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-7` | A missing or invalid weather code returns null while a valid temperature remains usable. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-8` | Provider errors, timeouts, invalid JSON, malformed location data or invalid temperature return 502 `provider_failure` without leaking upstream details. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
| `aac-weather-api-9` | A country input matching multiple country codes returns 409 `ambiguous_location` without calling the provider. | [API unit tests](../../../packages/weather-app/tests/unit/weather-api.test.ts) — planned |
