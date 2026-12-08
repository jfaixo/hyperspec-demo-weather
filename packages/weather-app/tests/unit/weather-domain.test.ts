import { describe, expect, it } from 'vitest';
import {
  createCurrentWeatherResult,
  getLocalizedWeatherState,
  resolveNamedLocation,
  type BrowserLocationDomainEntity,
  type CurrentWeatherObservationDomainEntity,
  type NamedLocationDomainEntity,
} from '../../src/domain/weather.js';

describe('weather domain public API', () => {
  // Specification: specs/01-cross-cutting/functional/glossary.md, aac-weather-glossary-1.
  it('aac_weather_glossary_1_uses_current_temperature_instead_of_forecast_or_daily_aggregates', function aac_weather_glossary_1_uses_current_temperature_instead_of_forecast_or_daily_aggregates() {
    const location: NamedLocationDomainEntity = {
      kind: 'named',
      city: 'Paris',
      country: 'France',
      coordinates: { latitude: 48.8566, longitude: 2.3522 },
    };
    const observation = {
      current: { temperatureCelsius: 12.4, weatherCode: 0 },
      forecast: { temperatureCelsius: 21.8 },
      daily: { temperatureCelsius: 17.1 },
    } satisfies CurrentWeatherObservationDomainEntity & {
      forecast: { temperatureCelsius: number };
      daily: { temperatureCelsius: number };
    };

    const result = createCurrentWeatherResult(location, observation, 'en');

    expect(result.temperatureCelsius).toBe(12.4);
    expect(result.weatherState).toBe('Clear');
  });

  // Specification: specs/01-cross-cutting/functional/domain-entities.md, aac-weather-entities-1.
  it('aac_weather_entities_1_associates_named_and_browser_locations_with_current_weather_without_resolving_ambiguity', function aac_weather_entities_1_associates_named_and_browser_locations_with_current_weather_without_resolving_ambiguity() {
    const namedLocation: NamedLocationDomainEntity = {
      kind: 'named',
      city: 'Paris',
      country: 'France',
      coordinates: { latitude: 48.8566, longitude: 2.3522 },
    };
    const browserLocation: BrowserLocationDomainEntity = {
      kind: 'browser',
      coordinates: { latitude: 45.5019, longitude: -73.5674 },
    };
    const observation: CurrentWeatherObservationDomainEntity = {
      current: { temperatureCelsius: 8.2, weatherCode: 61 },
    };

    const namedResolution = resolveNamedLocation([namedLocation]);
    const browserResultEnglish = createCurrentWeatherResult(browserLocation, observation, 'en');
    const browserResult = createCurrentWeatherResult(browserLocation, observation, 'fr');
    const ambiguousResolution = resolveNamedLocation([namedLocation, {
      ...namedLocation,
      city: 'Paris-sur-Mer',
    }]);
    const missingResolution = resolveNamedLocation([]);

    expect(namedResolution).toEqual({ kind: 'resolved', location: namedLocation });
    expect(missingResolution).toEqual({ kind: 'not-found' });
    expect(ambiguousResolution).toEqual({
      kind: 'ambiguous',
      candidates: [namedLocation, { ...namedLocation, city: 'Paris-sur-Mer' }],
    });

    if (namedResolution.kind !== 'resolved') {
      throw new Error('Expected the single named location to resolve');
    }

    const namedResult = createCurrentWeatherResult(namedResolution.location, observation, 'fr');

    expect(namedResult.locationDisplay).toEqual({
      kind: 'named',
      city: 'Paris',
      country: 'France',
    });
    expect(namedResult).toMatchObject({
      temperatureCelsius: 8.2,
      weatherState: 'Pluie',
    });
    expect(browserResultEnglish.locationDisplay).toEqual({
      kind: 'browser',
      label: 'Current location',
    });
    expect(browserResult.locationDisplay).toEqual({
      kind: 'browser',
      label: 'Position actuelle',
    });
    expect(browserResult).toMatchObject({
      temperatureCelsius: 8.2,
      weatherState: 'Pluie',
    });
  });

  // Specification: specs/01-cross-cutting/functional/spec.md, aac-weather-domain-1.
  it('aac_weather_domain_1_localizes_every_listed_weather_code_in_english_and_french', function aac_weather_domain_1_localizes_every_listed_weather_code_in_english_and_french() {
    const localizedWeatherStates = [
      { codes: [0], english: 'Clear', french: 'Dégagé' },
      { codes: [1, 2, 3], english: 'Cloudy', french: 'Nuageux' },
      { codes: [45, 48], english: 'Fog', french: 'Brouillard' },
      { codes: [51, 53, 55, 56, 57], english: 'Drizzle', french: 'Bruine' },
      { codes: [61, 63, 65, 66, 67], english: 'Rain', french: 'Pluie' },
      { codes: [71, 73, 75, 77], english: 'Snow', french: 'Neige' },
      { codes: [80, 81, 82], english: 'Rain showers', french: 'Averses de pluie' },
      { codes: [85, 86], english: 'Snow showers', french: 'Averses de neige' },
      { codes: [95, 96, 99], english: 'Thunderstorm', french: 'Orage' },
    ];

    for (const weatherState of localizedWeatherStates) {
      for (const weatherCode of weatherState.codes) {
        expect(getLocalizedWeatherState(weatherCode, 'en')).toBe(weatherState.english);
        expect(getLocalizedWeatherState(weatherCode, 'fr')).toBe(weatherState.french);
      }
    }
  });

  // Specification: specs/01-cross-cutting/functional/spec.md, aac-weather-domain-2.
  it('aac_weather_domain_2_localizes_missing_non_integer_and_unlisted_codes_as_unknown', function aac_weather_domain_2_localizes_missing_non_integer_and_unlisted_codes_as_unknown() {
    const unknownWeatherCodes = [undefined, null, 2.5, Number.NaN, -1, 4, 100];

    for (const weatherCode of unknownWeatherCodes) {
      expect(getLocalizedWeatherState(weatherCode, 'en')).toBe('Unknown weather');
      expect(getLocalizedWeatherState(weatherCode, 'fr')).toBe('État météo inconnu');
    }
  });
});
