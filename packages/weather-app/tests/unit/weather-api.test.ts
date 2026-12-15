import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWeatherApi } from '../../src/api/weather-api';
import { createOpenMeteoProvider } from '../../src/adapters/open-meteo-provider';
import type { CountryCatalogPort } from '../../src/ports/weather-api';
import { isoCountryCatalog } from '../../src/adapters/iso-country-catalog';
import { GET as getLocations } from '../../src/pages/api/locations';
import { GET as getWeather } from '../../src/pages/api/weather';

const LOCATION = {
  name: 'Paris',
  country: 'France',
  country_code: 'FR',
  latitude: 48.8566,
  longitude: 2.3522,
};

function request(path: string, params: Record<string, string> | [string, string][]): Request {
  const search = new URLSearchParams(params);
  return new Request(`http://weather.test${path}?${search.toString()}`);
}

async function callRoute(
  route: typeof getLocations | typeof getWeather,
  incoming: Request,
): Promise<Response> {
  return route({ request: incoming } as never);
}

function stubFetch(
  implementation: (url: URL, init?: RequestInit) => Response | Promise<Response>,
): ReturnType<typeof vi.fn> {
  const fetchStub = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? new URL(input.url) : new URL(input);
    return Promise.resolve(implementation(url, init));
  });
  vi.stubGlobal('fetch', fetchStub);
  return fetchStub;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('weather API routes', () => {
  it('uses the public Open-Meteo provider endpoints and rejects unsuccessful responses', async () => {
    vi.stubEnv('OPEN_METEO_GEOCODING_BASE_URL', '');
    vi.stubEnv('OPEN_METEO_WEATHER_BASE_URL', '');
    const fetchPort = vi.fn(async (
      _input: string | URL | Request,
      _init?: RequestInit,
    ) => Response.json({ results: [] }));
    const provider = createOpenMeteoProvider(fetchPort);

    await provider.searchLocations({ city: 'Paris', countryCode: 'FR', language: 'fr' });
    await provider.getCurrentWeather({ latitude: 48.8566, longitude: 2.3522 });

    expect(fetchPort).toHaveBeenCalledTimes(2);
    const geocodingInput = fetchPort.mock.calls[0]?.[0];
    const geocodingUrl = new URL(geocodingInput instanceof Request ? geocodingInput.url : geocodingInput!);
    expect(geocodingUrl.origin + geocodingUrl.pathname)
      .toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect(Object.fromEntries(geocodingUrl.searchParams)).toEqual({
      name: 'Paris',
      countryCode: 'FR',
      language: 'fr',
      count: '2',
    });
    const weatherInput = fetchPort.mock.calls[1]?.[0];
    const weatherUrl = new URL(weatherInput instanceof Request ? weatherInput.url : weatherInput!);
    expect(weatherUrl.origin + weatherUrl.pathname)
      .toBe('https://api.open-meteo.com/v1/forecast');
    expect(Object.fromEntries(weatherUrl.searchParams)).toEqual({
      latitude: '48.8566',
      longitude: '2.3522',
      current: 'temperature_2m,weather_code',
      temperature_unit: 'celsius',
    });
    expect(fetchPort.mock.calls.every(([, options]) => options?.signal instanceof AbortSignal)).toBe(true);

    vi.stubEnv('OPEN_METEO_GEOCODING_BASE_URL', 'https://weather.test/geocode');
    vi.stubEnv('OPEN_METEO_WEATHER_BASE_URL', 'https://weather.test/current');
    const configuredFetch = vi.fn(async (
      _input: string | URL | Request,
      _init?: RequestInit,
    ) => Response.json({}));
    const configuredProvider = createOpenMeteoProvider(configuredFetch);
    await configuredProvider.searchLocations({ city: 'Ottawa', countryCode: 'CA', language: 'en' });
    await configuredProvider.getCurrentWeather({ latitude: 45.4, longitude: -75.7 });
    expect(configuredFetch.mock.calls.map(([input]) => {
      const url = new URL(input instanceof Request ? input.url : input);
      return url.origin + url.pathname;
    }))
      .toEqual(['https://weather.test/geocode', 'https://weather.test/current']);

    const failingProvider = createOpenMeteoProvider(async () => new Response(null, { status: 503 }));
    await expect(failingProvider.searchLocations({
      city: 'Paris',
      countryCode: 'FR',
      language: 'en',
    })).rejects.toThrow('Open-Meteo request failed');
  });

  it('resolves localized ISO country entries from the public catalog', async () => {
    const countries = isoCountryCatalog.listCountries();
    const byCode = new Map(countries.map((country) => [country.code, country]));

    expect(countries).toHaveLength(249);
    expect(byCode.get('US')).toEqual({
      code: 'US',
      englishName: 'United States',
      frenchName: 'États-Unis',
    });
    expect(byCode.get('FR')).toEqual({
      code: 'FR',
      englishName: 'France',
      frenchName: 'France',
    });

    vi.resetModules();
    const requestedLocales: string[][] = [];
    vi.stubGlobal('Intl', {
      DisplayNames: class {
        private readonly locale: string | undefined;

        constructor(locales: string[]) {
          requestedLocales.push(locales);
          this.locale = locales[0];
        }

        of(code: string): string {
          return `${this.locale}:${code}`;
        }
      },
    });
    try {
      const { isoCountryCatalog: isolatedCatalog } = await import('../../src/adapters/iso-country-catalog.js');
      const isolatedFrance = isolatedCatalog.listCountries().find(({ code }) => code === 'FR');
      expect(requestedLocales).toEqual([['en'], ['fr']]);
      expect(isolatedFrance).toEqual({
        code: 'FR',
        englishName: 'en:FR',
        frenchName: 'fr:FR',
      });
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it('aac_weather_api_1 resolves country names and ISO codes with documented geocoding parameters', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-1
    const fetchStub = stubFetch((url) => Response.json({
      results: [url.searchParams.get('countryCode') === 'CI'
        ? {
            ...LOCATION,
            name: 'Abidjan',
            country: 'Côte d’Ivoire',
            country_code: 'CI',
          }
        : LOCATION],
    }));
    const queries = [
      ['France', 'fr', 'FR', 'Paris', 'France'],
      ['FR', 'en', 'FR', 'Paris', 'France'],
      ['CÔTE D’IVOIRE', 'fr', 'CI', 'Abidjan', 'Côte d’Ivoire'],
      ['COTE D’IVOIRE', 'fr', 'CI', 'Abidjan', 'Côte d’Ivoire'],
      ['  France  ', 'en', 'FR', 'Paris', 'France'],
      ['FR', 'en', 'FR', 'Paris', 'France', 'PA'],
    ];
    for (const [country, language, code, name, resolvedCountry, city = 'Paris'] of queries) {
      const response = await callRoute(
        getLocations,
        request('/api/locations', { city: `  ${city}  `, country, language }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        location: {
          name,
          country: resolvedCountry,
          latitude: 48.8566,
          longitude: 2.3522,
        },
      });
    }

    expect(fetchStub).toHaveBeenCalledTimes(queries.length);
    for (let index = 0; index < fetchStub.mock.calls.length; index += 1) {
      const [input, init] = fetchStub.mock.calls[index];
      const url = new URL(input instanceof Request ? input.url : input);
      expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
      expect(Object.fromEntries(url.searchParams)).toEqual({
        name: queries[index][5] ?? 'Paris',
        countryCode: queries[index][2],
        language: queries[index][1],
        count: '2',
      });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }

    vi.resetModules();
    vi.stubGlobal('Intl', {
      DisplayNames: class {
        of(): undefined {
          return undefined;
        }
      },
    });
    try {
      const { isoCountryCatalog } = await import('../../src/adapters/iso-country-catalog.js');
      expect(isoCountryCatalog.listCountries().find(({ code }) => code === 'FR')).toEqual({
        code: 'FR',
        englishName: 'FR',
        frenchName: 'FR',
      });

      const api = createWeatherApi({
        searchLocations: async () => ({ results: [LOCATION] }),
        getCurrentWeather: async () => ({ current: { temperature_2m: 1 } }),
      }, isoCountryCatalog);
      const response = await api.getLocations(
        request('/api/locations', { city: 'Paris', country: 'FR', language: 'en' }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        location: { name: 'Paris', country: 'France' },
      });
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it('aac_weather_api_2 returns not found for an empty geocoding result', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-2
    const fetchStub = stubFetch(() => Response.json({}));
    const response = await callRoute(
      getLocations,
      request('/api/locations', { city: 'Paris', country: 'France', language: 'en' }),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(await response.json()).toEqual({ error: { code: 'location_not_found' } });
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('aac_weather_api_3 returns ambiguity without selecting a location for two results', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-3
    const fetchStub = stubFetch(() => Response.json({
      results: [
        LOCATION,
        { ...LOCATION, name: 'Paris-sur-Seine', latitude: 49 },
      ],
    }));
    const response = await callRoute(
      getLocations,
      request('/api/locations', { city: 'Paris', country: 'FR', language: 'en' }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: 'ambiguous_location' } });
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('aac_weather_api_4 rejects invalid, unknown, missing, repeated and unsupported location parameters before provider access', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-4
    const fetchStub = stubFetch(() => Response.json({ results: [LOCATION] }));
    const cases: [string, string][] = [
      ['/api/locations?city=P&country=France&language=en', 'invalid_request'],
      ['/api/locations?city=%F0%9F%97%BA&country=France&language=en', 'invalid_request'],
      ['/api/locations?city=%20%20&country=France&language=en', 'invalid_request'],
      ['/api/locations?city=Pa%2Cris&country=France&language=en', 'invalid_request'],
      ['/api/locations?city=Paris&country=France&language=de', 'invalid_request'],
      ['/api/locations?city=Paris&country=Atlantis&language=en', 'invalid_request'],
      ['/api/locations?city=Paris&country=France', 'invalid_request'],
      ['/api/locations?city=Paris&city=Lyon&country=France&language=en', 'invalid_request'],
      ['/api/locations?city=Paris&country=France&language=en&extra=1', 'invalid_request'],
      ['/api/locations?city=Paris%ZZ&country=France&language=en', 'invalid_request'],
      ['/api/locations?city=Pa%FZ&country=France&language=en', 'invalid_request'],
    ];

    for (const [url, code] of cases) {
      const response = await callRoute(getLocations, new Request(`http://weather.test${url}`));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code } });
    }
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('aac_weather_api_5 returns valid Celsius observations and sends the documented weather query', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-5
    const fetchStub = stubFetch(() => Response.json({
      current: { temperature_2m: 12.34, weather_code: 3 },
    }));
    for (const [latitude, longitude] of [
      ['-90', '-180'],
      ['90', '180'],
      ['+45.5', '-73.25e0'],
      ['.12', '1e-10'],
    ]) {
      const response = await callRoute(
        getWeather,
        request('/api/weather', { latitude, longitude }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ temperatureCelsius: 12.34, weatherCode: 3 });
    }

    expect(fetchStub).toHaveBeenCalledTimes(4);
    for (const [input] of fetchStub.mock.calls) {
      const url = new URL(input instanceof Request ? input.url : input);
      expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
      expect(url.searchParams.get('current')).toBe('temperature_2m,weather_code');
      expect(url.searchParams.get('temperature_unit')).toBe('celsius');
    }
  });

  it('aac_weather_api_6 rejects missing, repeated, malformed and out-of-range coordinates without provider access', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-6
    const fetchStub = stubFetch(() => Response.json({ current: { temperature_2m: 1 } }));
    const invalidRequests = [
      '/api/weather?latitude=1',
      '/api/weather?latitude=1&latitude=2&longitude=1',
      '/api/weather?latitude=Infinity&longitude=1',
      '/api/weather?latitude=1e999&longitude=1',
      '/api/weather?latitude=abc&longitude=1',
      '/api/weather?latitude=91&longitude=1',
      '/api/weather?latitude=1&longitude=-181',
      '/api/weather?latitude=0x1&longitude=1',
      '/api/weather?latitude=.12&longitude=1e+10',
      '/api/weather?latitude=1&longitude=1&extra=1',
    ];
    for (const path of invalidRequests) {
      const response = await callRoute(
        getWeather,
        new Request(`http://weather.test${path}`),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code: 'invalid_request' } });
    }
    expect(fetchStub).not.toHaveBeenCalled();

    vi.spyOn(URLSearchParams.prototype, 'get').mockReturnValue(null);
    const missingValueResponse = await callRoute(
      getWeather,
      request('/api/weather', { latitude: '1', longitude: '1' }),
    );
    expect(missingValueResponse.status).toBe(400);
    expect(await missingValueResponse.json()).toEqual({
      error: { code: 'invalid_request' },
    });
  });

  it('aac_weather_api_7 returns null for missing or invalid weather codes and preserves temperature', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-7
    const payloads = [
      { current: { temperature_2m: -2.5 } },
      { current: { temperature_2m: -2.5, weather_code: 'unknown' } },
      { current: { temperature_2m: -2.5, weather_code: 3.5 } },
    ];
    let responseIndex = 0;
    stubFetch(() => Response.json(payloads[responseIndex++]));
    for (let index = 0; index < payloads.length; index += 1) {
      const response = await callRoute(
        getWeather,
        request('/api/weather', { latitude: '0', longitude: '0' }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ temperatureCelsius: -2.5, weatherCode: null });
    }
  });

  it('aac_weather_api_8 maps provider, timeout, JSON and malformed-data failures to a sanitized 502', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-8
    const failures: Array<{
      route: 'locations' | 'weather';
      respond: () => Response | Promise<Response>;
    }> = [
      { route: 'weather', respond: () => new Response('upstream diagnostic secret', { status: 503 }) },
      { route: 'weather', respond: () => Promise.reject(new Error('timeout diagnostic secret')) },
      { route: 'locations', respond: () => new Response('{not json') },
      { route: 'locations', respond: () => Response.json({ results: [{}] }) },
      { route: 'weather', respond: () => Response.json({ current: { temperature_2m: 'not finite' } }) },
      { route: 'weather', respond: () => Response.json({}) },
      { route: 'locations', respond: () => Response.json(null) },
      { route: 'locations', respond: () => Response.json({ results: {} }) },
      { route: 'locations', respond: () => Response.json({ results: [null] }) },
      { route: 'locations', respond: () => Response.json([]) },
      { route: 'weather', respond: () => Response.json([]) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, name: '' }] }) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, name: ' ' }] }) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, country: ' ' }] }) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, country_code: 'US' }] }) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, latitude: 90.1 }] }) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, longitude: -180.1 }] }) },
      { route: 'locations', respond: () => Response.json({ results: [{ ...LOCATION, latitude: '48.8' }] }) },
      { route: 'weather', respond: () => Response.json({ current: { temperature_2m: '12' } }) },
    ];
    for (const failure of failures) {
      stubFetch(() => failure.respond());
      const isLocation = failure.route === 'locations';
      const response = await callRoute(
        isLocation ? getLocations : getWeather,
        isLocation
          ? request('/api/locations', { city: 'Paris', country: 'France', language: 'en' })
          : request('/api/weather', { latitude: '48', longitude: '2' }),
      );
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: { code: 'provider_failure' } });
      expect(response.headers.get('Content-Type')).toBe('application/json');
    }
    expect(JSON.stringify(await (await callRoute(
      getLocations,
      request('/api/locations', { city: 'Paris', country: 'France', language: 'en' }),
    )).json())).not.toContain('secret');

    const arrayCandidate = Object.assign([], LOCATION);
    const arrayCandidateApi = createWeatherApi({
      searchLocations: async () => ({ results: [arrayCandidate] }),
      getCurrentWeather: async () => ({ current: { temperature_2m: 1 } }),
    }, isoCountryCatalog);
    const arrayCandidateResponse = await arrayCandidateApi.getLocations(
      request('/api/locations', { city: 'Paris', country: 'France', language: 'en' }),
    );
    expect(arrayCandidateResponse.status).toBe(502);

    const arrayPayloadApi = createWeatherApi({
      searchLocations: async () => Object.assign([], { results: [LOCATION] }),
      getCurrentWeather: async () => ({ current: { temperature_2m: 1 } }),
    }, isoCountryCatalog);
    const arrayPayloadResponse = await arrayPayloadApi.getLocations(
      request('/api/locations', { city: 'Paris', country: 'France', language: 'en' }),
    );
    expect(arrayPayloadResponse.status).toBe(502);

    const infiniteTemperatureApi = createWeatherApi({
      searchLocations: async () => ({ results: [] }),
      getCurrentWeather: async () => ({
        current: { temperature_2m: Number.POSITIVE_INFINITY },
      }),
    }, isoCountryCatalog);
    const infiniteTemperatureResponse = await infiniteTemperatureApi.getWeather(
      request('/api/weather', { latitude: '0', longitude: '0' }),
    );
    expect(infiniteTemperatureResponse.status).toBe(502);
  });

  it('aac_weather_api_9 rejects a country name matching multiple codes without calling geocoding', async () => {
    // Spec: specs/02-components/weather-app/spec.md#aac-weather-api-9
    const countries: CountryCatalogPort = {
      listCountries: () => [
        { code: 'AA', englishName: 'Shared Name', frenchName: 'Nom partagé' },
        { code: 'BB', englishName: 'Other Name', frenchName: 'Shared Name' },
      ],
    };
    const searchLocations = vi.fn(async () => ({ results: [LOCATION] }));
    const api = createWeatherApi({
      searchLocations,
      getCurrentWeather: async () => ({ current: { temperature_2m: 1 } }),
    }, countries);
    const response = await api.getLocations(
      request('/api/locations', { city: 'Paris', country: 'Shared Name', language: 'en' }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: 'ambiguous_location' } });
    expect(searchLocations).not.toHaveBeenCalled();
  });
});
