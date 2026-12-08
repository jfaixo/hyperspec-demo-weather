---
hyperspec-version: 0.3.1
status: DRAFT
---

# Current Weather

## Context & Goal

Provide a single-page Astro application that shows the current temperature and weather state for a named city and country or a browser-provided location. It supports English and French and selectable Celsius and Fahrenheit units.

## Functional Requirements

The [weather domain](./01-cross-cutting/functional/spec.md) defines shared terminology and weather states. The [weather app](./02-components/weather-app/spec.md) defines behavior and acceptance criteria; [end-to-end tests](./02-components/end-to-end-tests/spec.md) cover each feature journey.

Forecasts, other weather features, and deployment are outside this baseline.

## Technical Design

The [technical index](./01-cross-cutting/technical/spec.md) links architecture, workspace, and test specifications. The [directory map](./directory_map.md) navigates the full specification.
