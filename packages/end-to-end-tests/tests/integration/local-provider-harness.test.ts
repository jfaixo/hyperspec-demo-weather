import { afterEach, describe, expect, it } from 'vitest';
import { startTestHarness, type TestHarness } from '../../src/test-harness';

describe('local provider test harness', () => {
  let harness: TestHarness | undefined;

  afterEach(async () => {
    await harness?.stop();
    harness = undefined;
  });

  it('serves app API responses from the deterministic local Open-Meteo stub', async () => {
    harness = await startTestHarness({ appUrl: 'http://127.0.0.1:4322' });

    const locationResponse = await fetch(
      `${harness.appUrl}/api/locations?city=Paris&country=France&language=en`,
    );
    const weatherResponse = await fetch(
      `${harness.appUrl}/api/weather?latitude=48.8566&longitude=2.3522`,
    );

    expect(locationResponse.status).toBe(200);
    expect(await locationResponse.json()).toEqual({
      location: {
        name: 'Paris',
        country: 'France',
        latitude: 48.8566,
        longitude: 2.3522,
      },
    });
    expect(weatherResponse.status).toBe(200);
    expect(await weatherResponse.json()).toEqual({
      temperatureCelsius: 18.5,
      weatherCode: 1,
    });
  }, 20_000);
});
