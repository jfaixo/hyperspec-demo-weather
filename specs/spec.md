---
hyperspec-version: 0.3.1
status: ALIGNED
---

# Current Weather

## Context & Goal

People need a straightforward way to check current weather for a place of interest or where they are now. This project provides a current-weather experience for weather users: they can look up a named city and country or explicitly use their browser location, then see the temperature and weather state in English or French and in Celsius or Fahrenheit.

## Functional Requirements

The [weather domain](./01-cross-cutting/functional/spec.md) defines shared terminology, entities and weather states. The [weather app](./02-components/weather-app/spec.md) defines behavior and acceptance criteria; [end-to-end tests](./02-components/end-to-end-tests/spec.md) cover each feature journey.

Forecasts, other weather features, and deployment are outside this baseline.

## Technical Design

The [technical index](./01-cross-cutting/technical/spec.md) links architecture, workspace, and test specifications. The [directory map](./directory_map.md) navigates the full specification.
