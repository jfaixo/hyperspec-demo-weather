import type {
  FetchPort,
  GeocodingQuery,
  WeatherProviderPort,
  WeatherQuery,
} from '../ports/weather-api';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const PROVIDER_TIMEOUT_MS = 10_000;

function configuredUrl(environmentVariable: string, defaultUrl: string): URL {
  return new URL(process.env[environmentVariable] || defaultUrl);
}

export function createOpenMeteoProvider(fetchPort: FetchPort): WeatherProviderPort {
  async function getJson(url: URL): Promise<unknown> {
    const response = await fetchPort(url, {
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error('Open-Meteo request failed');
    }

    return response.json() as Promise<unknown>;
  }

  return {
    searchLocations(query: GeocodingQuery): Promise<unknown> {
      const url = configuredUrl('OPEN_METEO_GEOCODING_BASE_URL', GEOCODING_URL);
      url.search = new URLSearchParams({
        name: query.city,
        countryCode: query.countryCode,
        language: query.language,
        count: '2',
      }).toString();
      return getJson(url);
    },
    getCurrentWeather(query: WeatherQuery): Promise<unknown> {
      const url = configuredUrl('OPEN_METEO_WEATHER_BASE_URL', WEATHER_URL);
      url.search = new URLSearchParams({
        latitude: String(query.latitude),
        longitude: String(query.longitude),
        current: 'temperature_2m,weather_code',
        temperature_unit: 'celsius',
      }).toString();
      return getJson(url);
    },
  };
}
