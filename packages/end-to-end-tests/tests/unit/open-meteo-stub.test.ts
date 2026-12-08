import { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenMeteoStub, type OpenMeteoFixture } from '../../src/open-meteo-stub';

describe('createOpenMeteoStub', () => {
  let stop: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await stop?.();
    stop = undefined;
  });

  function fetchBounded(input: string | URL): Promise<Response> {
    return fetch(input, { signal: AbortSignal.timeout(300) });
  }

  async function startBounded(stub: ReturnType<typeof createOpenMeteoStub>) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        stub.start(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Open-Meteo stub did not start')), 300);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  it('serves deterministic Open-Meteo geocoding and forecast fixtures', async () => {
    const stub = createOpenMeteoStub({ port: 0 });
    const urls = await startBounded(stub);
    stop = () => stub.stop();

    const locationResponse = await fetchBounded(
      `${urls.geocodingUrl}?name=Paris&countryCode=FR&language=en&count=2`,
    );
    const forecastResponse = await fetchBounded(
      `${urls.weatherUrl}?latitude=48.8566&longitude=2.3522`,
    );

    const locationBody = await locationResponse.text();
    const forecastBody = await forecastResponse.text();
    await expect(startBounded(stub)).rejects.toThrow('already running');

    const fallback = await fetchBounded(`${urls.geocodingUrl}?name=&countryCode=`);
    const fallbackBody = await fallback.json();
    const unknownCountry = await fetchBounded(`${urls.geocodingUrl}?name=Oslo&countryCode=NO`);
    const unknownCountryBody = await unknownCountry.json();
    await stub.stop();
    stop = undefined;

    expect(locationResponse.status).toBe(200);
    expect(locationResponse.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(locationBody)).toEqual({
      results: [{
        name: 'Paris',
        country: 'France',
        country_code: 'FR',
        latitude: 48.8566,
        longitude: 2.3522,
      }],
    });
    expect(forecastResponse.status).toBe(200);
    expect(JSON.parse(forecastBody)).toEqual({
      current: { temperature_2m: 18.5, weather_code: 1 },
    });
    expect(fallbackBody).toMatchObject({
      results: [{ name: 'Paris', country: 'France', country_code: 'FR' }],
    });
    expect(unknownCountryBody).toMatchObject({
      results: [{
        name: 'Oslo',
        country: 'NO',
        country_code: 'NO',
        latitude: 39.7817,
        longitude: -89.6501,
      }],
    });
  });

  it('allows deterministic response fixtures to be supplied by a journey', async () => {
    const stub = createOpenMeteoStub({
      port: 0,
      fixtures: {
        geocoding: { results: [] },
        forecast: { current: { temperature_2m: 4, weather_code: 3 } },
      },
    });
    const urls = await startBounded(stub);
    stop = () => stub.stop();

    expect(await (await fetchBounded(urls.geocodingUrl)).json()).toEqual({ results: [] });
    expect(await (await fetchBounded(urls.weatherUrl)).json()).toEqual({
      current: { temperature_2m: 4, weather_code: 3 },
    });
  });

  it('selects deterministic geocoding fixtures from the request query', async () => {
    const stub = createOpenMeteoStub({ port: 0 });
    const urls = await startBounded(stub);
    stop = () => stub.stop();

    const ambiguous = await fetchBounded(
      `${urls.geocodingUrl}?name=Springfield&countryCode=US&language=en&count=2`,
    );
    const refined = await fetchBounded(
      `${urls.geocodingUrl}?name=Springfield+Heights&countryCode=US&language=en&count=2`,
    );

    const ambiguousPayload = await ambiguous.json();
    const refinedPayload = await refined.json();
    expect(ambiguousPayload.results).toHaveLength(2);
    expect(ambiguousPayload.results[1]).toMatchObject({
      latitude: 42.1015,
      longitude: -72.5898,
    });
    expect(refinedPayload.results).toHaveLength(1);
    expect(refinedPayload.results[0].name).toBe('Springfield Heights');
  });

  it('returns 404 for paths outside the Open-Meteo stub contract', async () => {
    const stub = createOpenMeteoStub({ port: 0 });
    const urls = await startBounded(stub);
    stop = () => stub.stop();

    const response = await fetchBounded(new URL('/v1/unknown', urls.geocodingUrl));
    const body = await response.text();
    await stub.stop();
    stop = undefined;
    expect(response.status).toBe(404);
    expect(JSON.parse(body)).toEqual({ error: 'not_found' });
  });

  it('serves request-aware custom fixtures and safely stops an idle server', async () => {
    const idle = createOpenMeteoStub();
    await idle.stop();
    const stub = createOpenMeteoStub({
      port: 0,
      fixtures: {
        geocoding: ((requestUrl: URL) => ({ requestedCity: requestUrl.searchParams.get('name') })) as OpenMeteoFixture,
        forecast: ((requestUrl: URL) => ({ requestedLatitude: requestUrl.searchParams.get('latitude') })) as OpenMeteoFixture,
      },
    });
    const urls = await startBounded(stub);
    stop = () => stub.stop();

    expect(await (await fetchBounded(`${urls.geocodingUrl}?name=Ottawa`)).json())
      .toEqual({ requestedCity: 'Ottawa' });
    expect(await (await fetchBounded(`${urls.weatherUrl}?latitude=45`)).json())
      .toEqual({ requestedLatitude: '45' });
  });

  it('rejects binding a second server to an occupied port', async () => {
    const first = createOpenMeteoStub({ port: 0 });
    const urls = await startBounded(first);
    stop = () => first.stop();
    const port = Number(new URL(urls.geocodingUrl).port);
    const second = createOpenMeteoStub({ port });

    await expect(startBounded(second)).rejects.toMatchObject({ code: 'EADDRINUSE' });
    await first.stop();
  });

  it('propagates server shutdown errors after the socket has closed', async () => {
    const stub = createOpenMeteoStub({ port: 0 });
    await startBounded(stub);
    stop = () => stub.stop();
    const close = Server.prototype.close;
    vi.spyOn(Server.prototype, 'close').mockImplementation(function (this: Server, callback?: (error?: Error) => void) {
      return close.call(this, (error) => callback?.(error ?? new Error('forced close error')));
    });

    await expect(stub.stop()).rejects.toThrow('forced close error');
  });
});
