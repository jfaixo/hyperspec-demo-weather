import { describe, expect, it, vi } from 'vitest';
import { createBrowserGeolocationPort } from '../../src/adapters/browser-geolocation.js';
import {
  createWeatherApp,
  type WeatherAppDependencies,
} from '../../src/application/weather-app.js';
import { createWeatherAppApiClient } from '../../src/adapters/weather-app-api-client.js';
import {
  WeatherAppPortError,
  type WeatherAppLocationLookupPort,
  type WeatherAppPortErrorCode,
} from '../../src/ports/weather-app.js';
import type { NamedLocationDomainEntity } from '../../src/domain/weather.js';

const PARIS: NamedLocationDomainEntity = {
  kind: 'named',
  city: 'Paris',
  country: 'France',
  coordinates: { latitude: 48.8566, longitude: 2.3522 },
};

function appError(code: WeatherAppPortErrorCode): WeatherAppPortError {
  return new WeatherAppPortError(code);
}

function setup(overrides: Partial<WeatherAppDependencies> = {}) {
  const findLocation = vi.fn(async () => PARIS);
  const getCurrentWeather = vi.fn(async () => ({
    current: { temperatureCelsius: 12.34, weatherCode: 0 },
  }));
  const getCurrentPosition = vi.fn(async () => ({
    latitude: 45.5019,
    longitude: -73.5674,
  }));
  const dependencies: WeatherAppDependencies = {
    locationLookup: { findLocation },
    weatherLookup: { getCurrentWeather },
    geolocation: { getCurrentPosition },
    ...overrides,
  };
  const app = createWeatherApp(dependencies);
  return { app, findLocation, getCurrentWeather, getCurrentPosition };
}

describe('weather app public API', () => {
  it('exposes every localized label and error message through the public state', async () => {
    const labels = {
      en: {
        title: 'Current Weather',
        city: 'City',
        country: 'Country',
        submit: 'Search weather',
        currentLocation: 'Use my location',
        language: 'Language',
        units: 'Temperature units',
        celsius: 'Celsius',
        fahrenheit: 'Fahrenheit',
        loading: 'Looking up the weather…',
      },
      fr: {
        title: 'Météo actuelle',
        city: 'Ville',
        country: 'Pays',
        submit: 'Rechercher la météo',
        currentLocation: 'Utiliser ma position',
        language: 'Langue',
        units: 'Unités de température',
        celsius: 'Celsius',
        fahrenheit: 'Fahrenheit',
        loading: 'Recherche de la météo…',
      },
    } as const;
    const messages = {
      invalid_input: [
        'Enter a city with at least two characters and a recognized country, without commas.',
        'Saisissez une ville d’au moins deux caractères et un pays reconnu, sans virgule.',
      ],
      not_found: [
        'No matching location was found. Check the city and country and try again.',
        'Aucun lieu correspondant. Vérifiez la ville et le pays, puis réessayez.',
      ],
      ambiguous_location: [
        'More than one location matched. Refine the city or country and try again.',
        'Plusieurs lieux correspondent. Précisez la ville ou le pays, puis réessayez.',
      ],
      permission_denied: [
        'Location permission was denied. You can search by city and country instead.',
        'L’autorisation de localisation a été refusée. Vous pouvez rechercher une ville et un pays.',
      ],
      geolocation_unavailable: [
        'Your location is unavailable. You can search by city and country instead.',
        'Votre position est indisponible. Vous pouvez rechercher une ville et un pays.',
      ],
      geolocation_timeout: [
        'The location request timed out. You can search by city and country instead.',
        'La demande de localisation a expiré. Vous pouvez rechercher une ville et un pays.',
      ],
      geolocation_unsupported: [
        'Location is not supported. You can search by city and country instead.',
        'La localisation n’est pas prise en charge. Vous pouvez rechercher une ville et un pays.',
      ],
      request_failed: [
        'Weather could not be loaded. Please try again.',
        'La météo n’a pas pu être chargée. Réessayez.',
      ],
    } as const;

    const { app: labelsApp } = setup();
    expect(labelsApp.getState().labels).toEqual(labels.en);
    labelsApp.setLanguage('fr');
    expect(labelsApp.getState().labels).toEqual(labels.fr);

    for (const [code, [english, french]] of Object.entries(messages)) {
      const { app } = setup({
        locationLookup: {
          findLocation: async () => {
            if (code === 'request_failed') throw new Error('provider failure');
            const portCode = code === 'invalid_input'
              ? 'invalid_request'
              : code === 'not_found'
                ? 'location_not_found'
                : code as WeatherAppPortErrorCode;
            throw appError(portCode);
          },
        },
        weatherLookup: { getCurrentWeather: async () => ({ current: { temperatureCelsius: 1 } }) },
        geolocation: {
          getCurrentPosition: async () => {
            throw appError(code as WeatherAppPortErrorCode);
          },
        },
      });

      if (code === 'invalid_input') {
        app.setManualInput('city', 'P');
        await app.submitManualLookup();
      } else if (code.startsWith('geolocation_') || code === 'permission_denied') {
        await app.useCurrentLocation();
      } else {
        app.setManualInput('city', 'Paris');
        app.setManualInput('country', 'France');
        await app.submitManualLookup();
      }

      expect(app.getState().error?.code).toBe(code);
      expect(app.getState().error?.message).toBe(english);
      app.setLanguage('fr');
      expect(app.getState().error?.message).toBe(french);
    }
  });

  it('rejects malformed success and error payloads at the public API client boundary', async () => {
    const jsonResponse = (payload: unknown, ok = true) => ({
      ok,
      json: async () => payload,
    }) as Response;
    const invalidPayloads = [
      () => Response.json(null),
      () => Response.json([]),
      () => Response.json({ location: null }),
      () => Response.json({ location: [] }),
    ];

    for (const createResponse of invalidPayloads) {
      const locationClient = createWeatherAppApiClient(async () => createResponse());
      await expect(locationClient.findLocation('Paris', 'France', 'en'))
        .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });
      const weatherClient = createWeatherAppApiClient(async () => createResponse());
      await expect(weatherClient.getCurrentWeather({ latitude: 0, longitude: 0 }))
        .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });
    }

    const locationArray = Object.assign([], {
      location: {
        name: 'Paris',
        country: 'France',
        latitude: 48.8566,
        longitude: 2.3522,
      },
    });
    const arrayLocationClient = createWeatherAppApiClient(async () => jsonResponse(locationArray));
    await expect(arrayLocationClient.findLocation('Paris', 'France', 'en'))
      .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });

    const weatherArray = Object.assign([], { temperatureCelsius: 12 });
    const arrayWeatherClient = createWeatherAppApiClient(async () => jsonResponse(weatherArray));
    await expect(arrayWeatherClient.getCurrentWeather({ latitude: 0, longitude: 0 }))
      .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });

    const errorArray = Object.assign([], { error: { code: 'location_not_found' } });
    const arrayErrorClient = createWeatherAppApiClient(async () => jsonResponse(errorArray, false));
    await expect(arrayErrorClient.findLocation('Paris', 'France', 'en'))
      .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });

    const undefinedErrorClient = createWeatherAppApiClient(
      async () => jsonResponse({ error: undefined }, false),
    );
    await expect(undefinedErrorClient.findLocation('Paris', 'France', 'en'))
      .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });

    const malformedErrorClient = createWeatherAppApiClient(async () => Response.json(null, { status: 502 }));
    await expect(malformedErrorClient.findLocation('Paris', 'France', 'en'))
      .rejects.toMatchObject({ name: 'WeatherAppPortError', code: 'provider_failure' });
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-1.
  it('aac_weather_app_1_starts_empty_with_english_and_celsius_without_automatic_lookup', function aac_weather_app_1_starts_empty_with_english_and_celsius_without_automatic_lookup() {
    const { app, findLocation, getCurrentWeather, getCurrentPosition } = setup();
    const listener = vi.fn();
    const unsubscribe = app.subscribe(listener);

    expect(app.getState()).toMatchObject({
      city: '',
      country: '',
      language: 'en',
      unit: 'celsius',
      loading: false,
      result: null,
      error: null,
      labels: {
        city: 'City',
        country: 'Country',
        submit: 'Search weather',
        currentLocation: 'Use my location',
      },
    });
    expect(findLocation).not.toHaveBeenCalled();
    expect(getCurrentWeather).not.toHaveBeenCalled();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    app.setManualInput('city', 'Paris');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    app.setManualInput('country', 'France');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-2.
  it('aac_weather_app_2_looks_up_trimmed_city_and_country_and_shows_the_returned_weather', async function aac_weather_app_2_looks_up_trimmed_city_and_country_and_shows_the_returned_weather() {
    const fetchPort = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input, 'http://weather.test');
      if (url.pathname === '/api/locations') {
        expect(Object.fromEntries(url.searchParams)).toEqual({
          city: 'Paris',
          country: 'France',
          language: 'en',
        });
        return Response.json({
          location: { name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522 },
        });
      }
      expect(Object.fromEntries(url.searchParams)).toEqual({
        latitude: '48.8566',
        longitude: '2.3522',
      });
      return Response.json({ temperatureCelsius: 12.34, weatherCode: 0 });
    });
    const apiClient = createWeatherAppApiClient(fetchPort);
    const { app } = setup({
      locationLookup: apiClient,
      weatherLookup: apiClient,
    });
    app.setManualInput('city', '  Paris  ');
    app.setManualInput('country', ' France ');

    await app.submitManualLookup();

    expect(app.getState().result).toMatchObject({
      city: 'Paris',
      country: 'France',
      temperatureCelsius: 12.34,
      temperature: '12.3',
      temperatureUnit: '°C',
      weatherState: 'Clear',
    });
    expect(fetchPort).toHaveBeenCalledTimes(2);
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-3.
  it('aac_weather_app_3_rejects_empty_short_or_comma_separated_input_before_lookup_and_allows_correction', async function aac_weather_app_3_rejects_empty_short_or_comma_separated_input_before_lookup_and_allows_correction() {
    const { app, findLocation } = setup();
    const invalidInputs = [
      ['', 'France'],
      ['P', 'France'],
      ['🗺', 'France'],
      ['Paris', ''],
      ['Pa,ris', 'France'],
      ['Paris', 'France, Belgique'],
    ];

    for (const [city, country] of invalidInputs) {
      app.setManualInput('city', city);
      app.setManualInput('country', country);
      await app.submitManualLookup();
      expect(app.getState().error?.code).toBe('invalid_input');
    }
    expect(findLocation).not.toHaveBeenCalled();

    app.setManualInput('city', 'PA');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();
    expect(findLocation).toHaveBeenLastCalledWith('PA', 'France', 'en');

    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();
    expect(app.getState().result?.city).toBe('Paris');

    const unknownCountryApp = createWeatherApp({
      locationLookup: createWeatherAppApiClient(async () => Response.json(
        { error: { code: 'invalid_request' } },
        { status: 400 },
      )),
      weatherLookup: { getCurrentWeather: async () => ({ current: { temperatureCelsius: 1 } }) },
      geolocation: { getCurrentPosition: async () => ({ latitude: 0, longitude: 0 }) },
    });
    unknownCountryApp.setLanguage('fr');
    unknownCountryApp.setManualInput('city', 'Paris');
    unknownCountryApp.setManualInput('country', 'Atlantis');
    await unknownCountryApp.submitManualLookup();
    expect(unknownCountryApp.getState().error).toMatchObject({
      code: 'invalid_input',
      message: expect.stringContaining('pays reconnu'),
    });
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-4.
  it('aac_weather_app_4_shows_localized_not_found_feedback_and_preserves_editable_input', async function aac_weather_app_4_shows_localized_not_found_feedback_and_preserves_editable_input() {
    const findLocation = vi.fn(async () => {
      throw appError('location_not_found');
    });
    const getCurrentWeather = vi.fn(async () => ({
      current: { temperatureCelsius: 1, weatherCode: 0 },
    }));
    const { app } = setup({
      locationLookup: { findLocation },
      weatherLookup: { getCurrentWeather },
    });
    app.setManualInput('city', 'Nowhere');
    app.setManualInput('country', 'France');

    await app.submitManualLookup();

    expect(app.getState()).toMatchObject({
      city: 'Nowhere',
      country: 'France',
      loading: false,
      result: null,
      error: { code: 'not_found', message: 'No matching location was found. Check the city and country and try again.' },
    });
    expect(findLocation).toHaveBeenCalledOnce();
    expect(getCurrentWeather).not.toHaveBeenCalled();
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-5.
  it('aac_weather_app_5_shows_ambiguity_and_does_not_request_weather_for_multiple_matches', async function aac_weather_app_5_shows_ambiguity_and_does_not_request_weather_for_multiple_matches() {
    const getCurrentWeather = vi.fn(async () => ({
      current: { temperatureCelsius: 1, weatherCode: 0 },
    }));
    const { app } = setup({
      locationLookup: {
        findLocation: async () => {
          throw appError('ambiguous_location');
        },
      },
      weatherLookup: { getCurrentWeather },
    });
    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');

    await app.submitManualLookup();

    expect(app.getState().error?.message).toContain('Refine the city or country');
    expect(app.getState().result).toBeNull();
    expect(getCurrentWeather).not.toHaveBeenCalled();
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-6.
  it('aac_weather_app_6_uses_explicit_browser_coordinates_and_labels_the_result_as_current_location', async function aac_weather_app_6_uses_explicit_browser_coordinates_and_labels_the_result_as_current_location() {
    const nativeGeolocation = {
      getCurrentPosition: vi.fn((success: (position: { coords: { latitude: number; longitude: number } }) => void) => {
        success({ coords: { latitude: 45.5019, longitude: -73.5674 } });
      }),
    };
    vi.stubGlobal('navigator', { geolocation: nativeGeolocation });
    try {
      const { app, getCurrentWeather } = setup({
        geolocation: createBrowserGeolocationPort(),
      });

      await app.useCurrentLocation();

      expect(nativeGeolocation.getCurrentPosition).toHaveBeenCalledWith(
        expect.any(Function),
        expect.any(Function),
        { timeout: 10_000 },
      );
      expect(getCurrentWeather).toHaveBeenCalledWith({ latitude: 45.5019, longitude: -73.5674 });
      expect(app.getState().result).toMatchObject({
        place: 'Current location',
        temperatureCelsius: 12.34,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-7.
  it('aac_weather_app_7_localizes_denied_geolocation_and_keeps_manual_lookup_available', async function aac_weather_app_7_localizes_denied_geolocation_and_keeps_manual_lookup_available() {
    let denied = true;
    const { app, findLocation } = setup({
      geolocation: createBrowserGeolocationPort({
        getCurrentPosition: (success, failure) => {
          if (denied) failure({ code: 1 });
          else success({ coords: { latitude: 0, longitude: 0 } });
        },
      }),
    });
    await app.useCurrentLocation();
    expect(app.getState().error?.message).toBe('Location permission was denied. You can search by city and country instead.');

    denied = false;
    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();
    expect(findLocation).toHaveBeenCalledTimes(1);
    expect(app.getState().result?.city).toBe('Paris');
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-8.
  it('aac_weather_app_8_handles_unsupported_unavailable_and_timed_out_geolocation_without_blocking_manual_search', async function aac_weather_app_8_handles_unsupported_unavailable_and_timed_out_geolocation_without_blocking_manual_search() {
    const { app, findLocation } = setup();
    const failures = [
      { code: 2, expected: 'geolocation_unavailable' as const },
      { code: 3, expected: 'geolocation_timeout' as const },
    ];
    const geolocationPorts = [
      createBrowserGeolocationPort(undefined),
      ...failures.map(({ code }) => createBrowserGeolocationPort({
        getCurrentPosition: (_success, failure) => failure({ code }),
      })),
    ];
    for (const [index, geolocation] of geolocationPorts.entries()) {
      const failingApp = createWeatherApp({
        locationLookup: { findLocation: async () => PARIS },
        weatherLookup: { getCurrentWeather: async () => ({ current: { temperatureCelsius: 1 } }) },
        geolocation,
      });
      await failingApp.useCurrentLocation();
      expect(failingApp.getState().error).not.toBeNull();
      expect(failingApp.getState().error?.code).toBe(
        index === 0 ? 'geolocation_unsupported' : failures[index - 1].expected,
      );
      failingApp.setManualInput('city', 'Paris');
      failingApp.setManualInput('country', 'France');
      await failingApp.submitManualLookup();
      expect(failingApp.getState().result?.city).toBe('Paris');
    }
    vi.stubGlobal('navigator', undefined);
    try {
      const withoutNavigator = createWeatherApp({
        locationLookup: { findLocation: async () => PARIS },
        weatherLookup: { getCurrentWeather: async () => ({ current: { temperatureCelsius: 1 } }) },
        geolocation: createBrowserGeolocationPort(),
      });
      await withoutNavigator.useCurrentLocation();
      expect(withoutNavigator.getState().error?.code).toBe('geolocation_unsupported');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(app.getState().result).toBeNull();
    expect(findLocation).not.toHaveBeenCalled();
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-9.
  it('aac_weather_app_9_shows_loading_and_retryable_localized_failure_without_a_stale_result', async function aac_weather_app_9_shows_loading_and_retryable_localized_failure_without_a_stale_result() {
    let shouldFail = false;
    const { app } = setup({
      weatherLookup: {
        getCurrentWeather: async () => {
          if (shouldFail) throw new Error('provider diagnostic');
          return { current: { temperatureCelsius: 3, weatherCode: 1 } };
        },
      },
    });
    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();
    expect(app.getState().result).not.toBeNull();

    shouldFail = true;
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const loadingApp = createWeatherApp({
      locationLookup: { findLocation: async () => PARIS },
      weatherLookup: {
        getCurrentWeather: async () => {
          await pending;
          throw new Error('network diagnostic');
        },
      },
      geolocation: { getCurrentPosition: async () => ({ latitude: 0, longitude: 0 }) },
    });
    loadingApp.setManualInput('city', 'Paris');
    loadingApp.setManualInput('country', 'France');
    const lookup = loadingApp.submitManualLookup();
    expect(loadingApp.getState()).toMatchObject({
      loading: true,
      result: null,
      labels: { loading: 'Looking up the weather…' },
    });
    finish();
    await lookup;
    expect(loadingApp.getState()).toMatchObject({
      loading: false,
      result: null,
      error: { code: 'request_failed' },
    });
    loadingApp.setLanguage('fr');
    expect(loadingApp.getState().error?.message).toContain('Réessayez');
    expect(shouldFail).toBe(true);
    expect(app.getState().result).not.toBeNull();

    const adapterFailureCases: Array<{
      path: string;
      response: () => Response | Promise<Response>;
      errorCode?: string;
    }> = [
      { path: '/api/weather', response: () => Response.json({ error: { code: 'provider_failure' } }, { status: 502 }) },
      { path: '/api/weather', response: () => new Response('{invalid json') },
      { path: '/api/weather', response: () => Response.json({ unexpected: true }) },
      { path: '/api/weather', response: () => Response.json({ temperatureCelsius: 1 }, { status: 502 }) },
      { path: '/api/weather', response: () => Promise.reject(new Error('offline')) },
      { path: '/api/locations', response: () => Response.json({ location: { name: 1 } }) },
      { path: '/api/locations', response: () => Response.json({}) },
      { path: '/api/locations', response: () => new Response('{invalid json') },
      { path: '/api/locations', response: () => Promise.reject(new Error('offline')) },
      { path: '/api/locations', response: () => Response.json({ error: { code: 'unknown' } }, { status: 502 }) },
      { path: '/api/locations', response: () => Response.json({ error: 'invalid' }, { status: 502 }) },
      {
        path: '/api/locations',
        response: () => Response.json({ error: { code: 'location_not_found' } }, { status: 404 }),
        errorCode: 'not_found',
      },
      {
        path: '/api/locations',
        response: () => Response.json({ error: { code: 'ambiguous_location' } }, { status: 409 }),
        errorCode: 'ambiguous_location',
      },
    ];
    for (const failureCase of adapterFailureCases) {
      const failedApp = createWeatherApp({
        locationLookup: createWeatherAppApiClient(async (input) => {
          const url = new URL(input instanceof Request ? input.url : input, 'http://weather.test');
          if (url.pathname === '/api/locations') {
            if (failureCase.path === '/api/locations') return failureCase.response();
            return Response.json({
              location: {
                name: 'Paris',
                country: 'France',
                latitude: 48.8566,
                longitude: 2.3522,
              },
            });
          }
          return Response.json({ location: {} });
        }),
        weatherLookup: createWeatherAppApiClient(async () => failureCase.response()),
        geolocation: { getCurrentPosition: async () => ({ latitude: 0, longitude: 0 }) },
      });
      failedApp.setManualInput('city', 'Paris');
      failedApp.setManualInput('country', 'France');
      await failedApp.submitManualLookup();
      expect(failedApp.getState().error?.code).toBe(failureCase.errorCode ?? 'request_failed');
    }
  });

  it('does not let a request invalidated by an invalid submission collide with a later lookup', async () => {
    let resolveOld!: (location: NamedLocationDomainEntity) => void;
    const oldLookup = new Promise<NamedLocationDomainEntity>((resolve) => {
      resolveOld = resolve;
    });
    const findLocation = vi.fn((city: string) => city === 'Old City'
      ? oldLookup
      : Promise.resolve({ ...PARIS, city }));
    const getCurrentWeather = vi.fn(async ({ latitude }: { latitude: number }) => ({
      current: { temperatureCelsius: latitude, weatherCode: 0 },
    }));
    const { app } = setup({
      locationLookup: { findLocation },
      weatherLookup: { getCurrentWeather },
    });

    app.setManualInput('city', 'Old City');
    app.setManualInput('country', 'France');
    const oldRequest = app.submitManualLookup();
    app.setManualInput('city', 'P');
    await app.submitManualLookup();
    expect(app.getState().error?.code).toBe('invalid_input');

    app.setManualInput('city', 'New City');
    await app.submitManualLookup();
    expect(app.getState().result?.city).toBe('New City');
    resolveOld({ ...PARIS, city: 'Old City', coordinates: { latitude: 1, longitude: 1 } });
    await oldRequest;

    expect(app.getState().result?.city).toBe('New City');
    expect(getCurrentWeather).toHaveBeenCalledTimes(1);
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-10.
  it('aac_weather_app_10_ignores_older_lookup_results_and_errors_after_a_newer_request', async function aac_weather_app_10_ignores_older_lookup_results_and_errors_after_a_newer_request() {
    let resolveOld!: (location: NamedLocationDomainEntity) => void;
    let rejectOld!: (error: Error) => void;
    let resolveOldWeather!: (observation: { current: { temperatureCelsius: number; weatherCode: number } }) => void;
    let resolveLatestWeather!: (observation: { current: { temperatureCelsius: number; weatherCode: number } }) => void;
    let markOldWeatherStarted!: () => void;
    let markLatestWeatherStarted!: () => void;
    const oldRequest = new Promise<NamedLocationDomainEntity>((resolve) => {
      resolveOld = resolve;
    });
    const oldErrorRequest = new Promise<NamedLocationDomainEntity>((_resolve, reject) => {
      rejectOld = reject;
    });
    const oldWeatherRequest = new Promise<{ current: { temperatureCelsius: number; weatherCode: number } }>((resolve) => {
      resolveOldWeather = resolve;
    });
    const latestWeatherRequest = new Promise<{ current: { temperatureCelsius: number; weatherCode: number } }>((resolve) => {
      resolveLatestWeather = resolve;
    });
    const oldWeatherStarted = new Promise<void>((resolve) => {
      markOldWeatherStarted = resolve;
    });
    const latestWeatherStarted = new Promise<void>((resolve) => {
      markLatestWeatherStarted = resolve;
    });
    const locationLookup: WeatherAppLocationLookupPort = {
      findLocation: (city) => city === 'Old result'
        ? oldRequest
        : city === 'Old error'
          ? oldErrorRequest
          : city === 'Old weather'
            ? Promise.resolve({
                ...PARIS,
                coordinates: { latitude: 1, longitude: 1 },
              })
            : city === 'Newest weather'
              ? Promise.resolve({
                  ...PARIS,
                  city: 'Latest location',
                  coordinates: { latitude: 2, longitude: 2 },
                })
          : Promise.resolve({ ...PARIS, city: 'Lyon' }),
    };
    const getCurrentWeather = vi.fn(({ latitude }: { latitude: number }) => {
      if (latitude === 1) {
        markOldWeatherStarted();
        return oldWeatherRequest;
      }
      if (latitude === 2) {
        markLatestWeatherStarted();
        return latestWeatherRequest;
      }
      return Promise.resolve({ current: { temperatureCelsius: latitude, weatherCode: 0 } });
    });
    const { app } = setup({
      locationLookup,
      weatherLookup: { getCurrentWeather },
    });
    app.setManualInput('city', 'Old result');
    app.setManualInput('country', 'France');
    const older = app.submitManualLookup();
    app.setManualInput('city', 'New');
    const newer = app.submitManualLookup();
    await newer;
    resolveOld({ ...PARIS, city: 'Old result' });
    await older;
    app.setManualInput('city', 'Old error');
    const olderError = app.submitManualLookup();
    app.setManualInput('city', 'Newest');
    await app.submitManualLookup();
    rejectOld(new Error('stale failure'));
    await olderError;

    expect(app.getState()).toMatchObject({
      city: 'Newest',
      loading: false,
      error: null,
      result: { city: 'Lyon' },
    });

    app.setManualInput('city', 'Old weather');
    const olderWeather = app.submitManualLookup();
    await oldWeatherStarted;
    app.setManualInput('city', 'Newest weather');
    const newestWeather = app.submitManualLookup();
    await latestWeatherStarted;
    resolveOldWeather({ current: { temperatureCelsius: 1, weatherCode: 0 } });
    await olderWeather;
    expect(app.getState()).toMatchObject({
      city: 'Newest weather',
      loading: true,
      result: null,
      error: null,
    });
    resolveLatestWeather({ current: { temperatureCelsius: 2, weatherCode: 0 } });
    await newestWeather;
    expect(app.getState()).toMatchObject({
      loading: false,
      result: { city: 'Latest location', temperatureCelsius: 2 },
    });
    expect(getCurrentWeather).toHaveBeenCalledTimes(4);
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-11.
  it('aac_weather_app_11_converts_unrounded_celsius_without_a_request_and_applies_selected_units_to_later_results', async function aac_weather_app_11_converts_unrounded_celsius_without_a_request_and_applies_selected_units_to_later_results() {
    const getCurrentWeather = vi.fn(async () => ({
      current: { temperatureCelsius: 10.04, weatherCode: 0 },
    }));
    const { app } = setup({ weatherLookup: { getCurrentWeather } });
    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();
    const callsAfterLookup = getCurrentWeather.mock.calls.length;

    app.setUnit('fahrenheit');
    expect(app.getState().result).toMatchObject({
      temperature: '50.1',
      temperatureUnit: '°F',
    });
    app.setUnit('celsius');
    expect(app.getState().result).toMatchObject({
      temperature: '10.0',
      temperatureUnit: '°C',
    });
    app.setUnit('fahrenheit');
    await app.submitManualLookup();

    expect(app.getState().result?.temperatureUnit).toBe('°F');
    expect(getCurrentWeather).toHaveBeenCalledTimes(callsAfterLookup + 1);
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-12.
  it('aac_weather_app_12_switches_visible_language_immediately_and_uses_it_for_later_location_searches', async function aac_weather_app_12_switches_visible_language_immediately_and_uses_it_for_later_location_searches() {
    const findLocation = vi.fn(async (_city: string, _country: string, _language: 'en' | 'fr') => PARIS);
    const { app } = setup({ locationLookup: { findLocation } });
    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();

    app.setLanguage('fr');
    expect(app.getState()).toMatchObject({
      labels: {
        title: 'Météo actuelle',
        city: 'Ville',
        country: 'Pays',
        submit: 'Rechercher la météo',
        currentLocation: 'Utiliser ma position',
        language: 'Langue',
        units: 'Unités de température',
        celsius: 'Celsius',
        fahrenheit: 'Fahrenheit',
      },
      result: { weatherState: 'Dégagé', place: 'Paris, France' },
    });
    app.setManualInput('city', 'Lyon');
    await app.submitManualLookup();
    expect(findLocation).toHaveBeenLastCalledWith('Lyon', 'France', 'fr');

    let finishWeather!: () => void;
    const pendingWeather = new Promise<{ current: { temperatureCelsius: number; weatherCode: number } }>((resolve) => {
      finishWeather = () => resolve({
        current: { temperatureCelsius: 1, weatherCode: 0 },
      });
    });
    const languageLoadingApp = setup({
      weatherLookup: { getCurrentWeather: async () => pendingWeather },
    }).app;
    languageLoadingApp.setManualInput('city', 'Paris');
    languageLoadingApp.setManualInput('country', 'France');
    const loadingLookup = languageLoadingApp.submitManualLookup();
    expect(languageLoadingApp.getState().labels.loading).toBe('Looking up the weather…');
    languageLoadingApp.setLanguage('fr');
    expect(languageLoadingApp.getState().labels.loading).toBe('Recherche de la météo…');
    finishWeather();
    await loadingLookup;
    expect(languageLoadingApp.getState().result?.weatherState).toBe('Dégagé');
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-13.
  it('aac_weather_app_13_resets_language_and_units_for_a_new_page_session', function aac_weather_app_13_resets_language_and_units_for_a_new_page_session() {
    const currentPage = setup().app;
    currentPage.setLanguage('fr');
    currentPage.setUnit('fahrenheit');

    const reloadedPage = setup().app;

    expect(reloadedPage.getState()).toMatchObject({
      language: 'en',
      unit: 'celsius',
    });
  });

  // Specification: specs/02-components/weather-app/spec.md#aac-weather-app-14.
  it('aac_weather_app_14_localizes_missing_and_unknown_weather_codes_with_a_valid_temperature', async function aac_weather_app_14_localizes_missing_and_unknown_weather_codes_with_a_valid_temperature() {
    for (const weatherCode of [undefined, 404]) {
      const { app } = setup({
        weatherLookup: createWeatherAppApiClient(async () => Response.json({
          temperatureCelsius: 8.25,
          weatherCode,
        })),
      });
      app.setLanguage('fr');
      app.setManualInput('city', 'Paris');
      app.setManualInput('country', 'France');
      await app.submitManualLookup();

      expect(app.getState().result).toMatchObject({
        temperature: '8.3',
        temperatureUnit: '°C',
        weatherState: 'État météo inconnu',
      });
    }
  });
});
