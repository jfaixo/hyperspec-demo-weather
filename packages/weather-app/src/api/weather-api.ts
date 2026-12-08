import type {
  CountryCatalogPort,
  CountryEntry,
  WeatherApiLanguage,
  WeatherProviderPort,
} from '../ports/weather-api';

type ApiErrorCode =
  | 'invalid_request'
  | 'location_not_found'
  | 'ambiguous_location'
  | 'provider_failure';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorResponse(code: ApiErrorCode, status: number): Response {
  return jsonResponse({ error: { code } }, status);
}

function normalizeCountryName(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en');
}

function resolveCountry(
  input: string,
  countries: readonly CountryEntry[],
): string | 'unknown' | 'ambiguous' {
  const normalized = normalizeCountryName(input);
  const matches = new Set(
    countries
      .filter((country) =>
        country.code.toLocaleLowerCase('en') === normalized
        || normalizeCountryName(country.englishName) === normalized
        || normalizeCountryName(country.frenchName) === normalized)
      .map((country) => country.code),
  );
  if (matches.size === 0) return 'unknown';
  if (matches.size > 1) return 'ambiguous';
  return [...matches][0];
}

function readParameters(
  url: URL,
  expectedNames: readonly string[],
): Record<string, string> | undefined {
  const params = [...url.searchParams.keys()];
  if (
    /%(?![0-9a-f]{2})/i.test(url.search)
    || params.some((name) => !expectedNames.includes(name))
    || expectedNames.some((name) => url.searchParams.getAll(name).length !== 1)
  ) {
    return undefined;
  }

  return Object.fromEntries(expectedNames.map((name) => [name, url.searchParams.get(name)!]));
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

function validLocation(candidate: unknown, countryCode: string): candidate is {
  name: string;
  country: string;
  country_code: string;
  latitude: number;
  longitude: number;
} {
  if (!isRecord(candidate)) return false;
  const location = candidate as Record<string, unknown>;
  return typeof location.name === 'string'
    && location.name.trim().length > 0
    && typeof location.country === 'string'
    && location.country.trim().length > 0
    && typeof location.country_code === 'string'
    && location.country_code.toUpperCase() === countryCode
    && typeof location.latitude === 'number'
    && inRange(location.latitude, -90, 90)
    && typeof location.longitude === 'number'
    && inRange(location.longitude, -180, 180);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === '[object Object]';
}

function parseDecimal(value: string): number | undefined {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export interface WeatherApi {
  getLocations(request: Request): Promise<Response>;
  getWeather(request: Request): Promise<Response>;
}

export function createWeatherApi(
  provider: WeatherProviderPort,
  countryCatalog: CountryCatalogPort,
): WeatherApi {
  return {
    async getLocations(request): Promise<Response> {
      const params = readParameters(new URL(request.url), ['city', 'country', 'language']);
      if (!params) return errorResponse('invalid_request', 400);

      const city = params.city.trim();
      const country = params.country.trim();
      const language = params.language as WeatherApiLanguage;
      if (
        Array.from(city).length < 2
        || city.includes(',')
        || !country
        || country.includes(',')
        || (language !== 'en' && language !== 'fr')
      ) {
        return errorResponse('invalid_request', 400);
      }

      const countryCode = resolveCountry(country, countryCatalog.listCountries());
      if (countryCode === 'unknown') return errorResponse('invalid_request', 400);
      if (countryCode === 'ambiguous') return errorResponse('ambiguous_location', 409);

      try {
        const payload = await provider.searchLocations({ city, countryCode, language });
        if (!isRecord(payload)) throw new Error();
        const candidates = payload.results === undefined ? [] : payload.results;
        if (!Array.isArray(candidates)) throw new Error();
        if (!candidates.every((candidate) => validLocation(candidate, countryCode))) {
          throw new Error();
        }
        if (candidates.length === 0) return errorResponse('location_not_found', 404);
        if (candidates.length > 1) return errorResponse('ambiguous_location', 409);

        const location = candidates[0];
        return jsonResponse({
          location: {
            name: location.name,
            country: location.country,
            latitude: location.latitude,
            longitude: location.longitude,
          },
        });
      } catch {
        return errorResponse('provider_failure', 502);
      }
    },

    async getWeather(request): Promise<Response> {
      const params = readParameters(new URL(request.url), ['latitude', 'longitude']);
      if (!params) return errorResponse('invalid_request', 400);

      const latitude = parseDecimal(params.latitude);
      const longitude = parseDecimal(params.longitude);
      if (
        latitude === undefined
        || longitude === undefined
        || !inRange(latitude, -90, 90)
        || !inRange(longitude, -180, 180)
      ) {
        return errorResponse('invalid_request', 400);
      }

      try {
        const payload = await provider.getCurrentWeather({ latitude, longitude });
        if (!isRecord(payload) || !isRecord(payload.current)) {
          throw new Error();
        }
        const temperature = payload.current.temperature_2m;
        if (!Number.isFinite(temperature)) {
          throw new Error();
        }
        const weatherCode = payload.current.weather_code;
        return jsonResponse({
          temperatureCelsius: temperature,
          weatherCode: Number.isInteger(weatherCode) ? weatherCode : null,
        });
      } catch {
        return errorResponse('provider_failure', 502);
      }
    },
  };
}
