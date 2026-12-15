import type { LocationCoordinatesDomainValue, NamedLocationDomainEntity } from '../domain/weather.js';
import type { FetchPort } from '../ports/weather-api.js';
import {
  WeatherAppPortError,
  type WeatherAppApiClientPort,
  type WeatherAppPortErrorCode,
} from '../ports/weather-app.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === '[object Object]';
}

function readJson(response: Response): Promise<unknown> {
  return response.json();
}

function readErrorCode(payload: unknown): WeatherAppPortErrorCode | undefined {
  if (!isRecord(payload) || !isRecord(payload.error)) return undefined;
  const code = payload.error.code;
  return code === 'invalid_request'
    || code === 'location_not_found'
    || code === 'ambiguous_location'
    ? code
    : undefined;
}

function validateLocation(payload: unknown): NamedLocationDomainEntity {
  if (!isRecord(payload) || !isRecord(payload.location)) {
    throw new WeatherAppPortError('provider_failure');
  }
  const location = payload.location;
  if (
    typeof location.name !== 'string'
    || typeof location.country !== 'string'
    || typeof location.latitude !== 'number'
    || !Number.isFinite(location.latitude)
    || typeof location.longitude !== 'number'
    || !Number.isFinite(location.longitude)
  ) {
    throw new WeatherAppPortError('provider_failure');
  }
  return {
    kind: 'named',
    city: location.name,
    country: location.country,
    coordinates: { latitude: location.latitude, longitude: location.longitude },
  };
}

function validateWeather(payload: unknown): {
  current: { temperatureCelsius: number; weatherCode?: number | null };
} {
  if (
    !isRecord(payload)
    || typeof payload.temperatureCelsius !== 'number'
    || !Number.isFinite(payload.temperatureCelsius)
  ) {
    throw new WeatherAppPortError('provider_failure');
  }
  const weatherCode = payload.weatherCode;
  return {
    current: {
      temperatureCelsius: payload.temperatureCelsius,
      weatherCode: typeof weatherCode === 'number' && Number.isInteger(weatherCode)
        ? weatherCode
        : null,
    },
  };
}

export function createWeatherAppApiClient(fetchPort: FetchPort): WeatherAppApiClientPort {
  return {
    async findLocation(city, country, language) {
      const query = new URLSearchParams({ city, country, language });
      let response: Response;
      try {
        response = await fetchPort(`/api/locations?${query.toString()}`);
      } catch {
        throw new WeatherAppPortError('network_failure');
      }
      const payload = await readJson(response);
      if (!response.ok) {
        throw new WeatherAppPortError(readErrorCode(payload) ?? 'provider_failure');
      }
      return validateLocation(payload);
    },

    async getCurrentWeather(coordinates: LocationCoordinatesDomainValue) {
      const query = new URLSearchParams({
        latitude: String(coordinates.latitude),
        longitude: String(coordinates.longitude),
      });
      let response: Response;
      try {
        response = await fetchPort(`/api/weather?${query.toString()}`);
      } catch {
        throw new WeatherAppPortError('network_failure');
      }
      const payload = await readJson(response);
      if (!response.ok) {
        throw new WeatherAppPortError(readErrorCode(payload) ?? 'provider_failure');
      }
      return validateWeather(payload);
    },
  };
}
