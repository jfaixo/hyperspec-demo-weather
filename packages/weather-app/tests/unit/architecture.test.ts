import { describe, expect, it, vi } from 'vitest';
import { createWeatherAppApiClient } from '../../src/adapters/weather-app-api-client.js';
import { createWeatherApp } from '../../src/application/weather-app.js';
import { WeatherAppPortError } from '../../src/ports/weather-app.js';

describe('weather app architecture boundaries', () => {
  // Specification: specs/01-cross-cutting/technical/logical-architecture.md#aac-logical-boundary-1.
  it('aac_logical_boundary_1_requests_geolocation_only_on_action_and_uses_its_coordinates', async function aac_logical_boundary_1_requests_geolocation_only_on_action_and_uses_its_coordinates() {
    const coordinates = { latitude: 45.5019, longitude: -73.5674 };
    const getCurrentPosition = vi.fn()
      .mockRejectedValueOnce(new WeatherAppPortError('geolocation_unavailable'))
      .mockResolvedValueOnce(coordinates);
    const getCurrentWeather = vi.fn(async () => ({
      current: { temperatureCelsius: 12.34, weatherCode: 0 },
    }));
    const app = createWeatherApp({
      locationLookup: { findLocation: vi.fn() },
      weatherLookup: { getCurrentWeather },
      geolocation: { getCurrentPosition },
    });

    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(getCurrentWeather).not.toHaveBeenCalled();

    await app.useCurrentLocation();
    expect(app.getState().error?.code).toBe('geolocation_unavailable');
    expect(getCurrentWeather).not.toHaveBeenCalled();

    await app.useCurrentLocation();
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(getCurrentWeather).toHaveBeenCalledExactlyOnceWith(coordinates);
    expect(app.getState().result?.place).toBe('Current location');
  });

  // Specification: specs/01-cross-cutting/technical/technical-architecture.md#aac-technical-boundary-1.
  it('aac_technical_boundary_1_uses_same_origin_api_routes_for_browser_location_and_weather_lookups', async function aac_technical_boundary_1_uses_same_origin_api_routes_for_browser_location_and_weather_lookups() {
    const appOrigin = 'https://weather.test';
    const position = { latitude: 45.5019, longitude: -73.5674 };
    const fetchPort = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input, appOrigin);
      if (url.pathname === '/api/locations') {
        return Response.json({
          location: { name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522 },
        });
      }
      if (url.pathname === '/api/weather') {
        return Response.json({ temperatureCelsius: 12.34, weatherCode: 0 });
      }
      throw new Error(`Unexpected browser request: ${url.href}`);
    });
    const apiClient = createWeatherAppApiClient(fetchPort);
    const app = createWeatherApp({
      locationLookup: apiClient,
      weatherLookup: apiClient,
      geolocation: { getCurrentPosition: vi.fn(async () => position) },
    });

    app.setManualInput('city', 'Paris');
    app.setManualInput('country', 'France');
    await app.submitManualLookup();
    await app.useCurrentLocation();

    const requests = fetchPort.mock.calls.map(([input]) => {
      const url = new URL(input instanceof Request ? input.url : input, appOrigin);
      return { origin: url.origin, pathname: url.pathname, searchParams: url.searchParams };
    });
    expect(requests.map(({ origin, pathname }) => ({ origin, pathname }))).toEqual([
      { origin: appOrigin, pathname: '/api/locations' },
      { origin: appOrigin, pathname: '/api/weather' },
      { origin: appOrigin, pathname: '/api/weather' },
    ]);
    expect(Object.fromEntries(requests[0].searchParams)).toEqual({
      city: 'Paris',
      country: 'France',
      language: 'en',
    });
    expect(Object.fromEntries(requests[1].searchParams)).toEqual({
      latitude: '48.8566',
      longitude: '2.3522',
    });
    expect(Object.fromEntries(requests[2].searchParams)).toEqual({
      latitude: String(position.latitude),
      longitude: String(position.longitude),
    });
  });
});
