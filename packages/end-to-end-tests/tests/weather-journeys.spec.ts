import { test, expect } from './fixtures';

// Specification: specs/02-components/end-to-end-tests/spec.md#aac-weather-journey-1.
test('aac_weather_journey_1_manually_finds_a_city_and_shows_current_weather', async function aac_weather_journey_1_manually_finds_a_city_and_shows_current_weather({ session }) {
  await session.page.goto('/');
  await session.page.getByLabel('City').fill('Paris');
  await session.page.getByLabel('Country').fill('France');
  await session.page.getByRole('button', { name: 'Search weather' }).click();

  await expect(session.page.getByRole('heading', { name: 'Paris, France' })).toBeVisible();
  await expect(session.page.locator('#temperature')).toHaveText('18.5°C');
  await expect(session.page.locator('#weather-state')).toHaveText('Cloudy');
});

// Specification: specs/02-components/end-to-end-tests/spec.md#aac-weather-journey-2.
test('aac_weather_journey_2_uses_granted_browser_location', async function aac_weather_journey_2_uses_granted_browser_location({ session }) {
  await session.context.setGeolocation({ latitude: 48.8566, longitude: 2.3522 });
  await session.context.grantPermissions(['geolocation'], {
    origin: 'http://127.0.0.1:4321',
  });
  await session.page.goto('/');
  await session.page.getByRole('button', { name: 'Use my location' }).click();

  await expect(session.page.getByRole('heading', { name: 'Current location' })).toBeVisible();
  await expect(session.page.locator('#temperature')).toHaveText('18.5°C');
  await expect(session.page.locator('#weather-state')).toHaveText('Cloudy');
});

// Specification: specs/02-components/end-to-end-tests/spec.md#aac-weather-journey-3.
test('aac_weather_journey_3_falls_back_to_manual_search_after_location_denial', async function aac_weather_journey_3_falls_back_to_manual_search_after_location_denial({ session }) {
  await session.context.grantPermissions([], { origin: 'http://127.0.0.1:4321' });
  await session.page.goto('/');
  await session.page.getByRole('button', { name: 'Use my location' }).click();
  await expect(session.page.getByRole('alert')).toContainText('permission was denied');

  await session.page.getByLabel('City').fill('Paris');
  await session.page.getByLabel('Country').fill('France');
  await session.page.getByRole('button', { name: 'Search weather' }).click();
  await expect(session.page.getByRole('heading', { name: 'Paris, France' })).toBeVisible();
  await expect(session.page.locator('#temperature')).toHaveText('18.5°C');
});

// Specification: specs/02-components/end-to-end-tests/spec.md#aac-weather-journey-4.
test('aac_weather_journey_4_converts_the_weather_result_to_fahrenheit', async function aac_weather_journey_4_converts_the_weather_result_to_fahrenheit({ session }) {
  await session.page.goto('/');
  await session.page.getByLabel('City').fill('Paris');
  await session.page.getByLabel('Country').fill('France');
  await session.page.getByRole('button', { name: 'Search weather' }).click();
  await expect(session.page.locator('#temperature')).toHaveText('18.5°C');

  await session.page.getByRole('button', { name: 'Fahrenheit' }).click();
  await expect(session.page.locator('#temperature')).toHaveText('65.3°F');
  await expect(session.page.getByRole('button', { name: 'Fahrenheit' })).toHaveAttribute('aria-pressed', 'true');
});

// Specification: specs/02-components/end-to-end-tests/spec.md#aac-weather-journey-5.
test('aac_weather_journey_5_searches_in_french_and_shows_localized_weather', async function aac_weather_journey_5_searches_in_french_and_shows_localized_weather({ session }) {
  await session.page.goto('/');
  await session.page.getByLabel('Language').selectOption('fr');
  await expect(session.page.getByRole('heading', { name: 'Météo actuelle' })).toBeVisible();
  await session.page.getByLabel('Ville').fill('Paris');
  await session.page.getByLabel('Pays').fill('France');
  await session.page.getByRole('button', { name: 'Rechercher la météo' }).click();

  await expect(session.page.getByRole('heading', { name: 'Paris, France' })).toBeVisible();
  await expect(session.page.locator('#temperature')).toHaveText('18.5°C');
  await expect(session.page.locator('#weather-state')).toHaveText('Nuageux');
});

// Specification: specs/02-components/end-to-end-tests/spec.md#aac-weather-journey-6.
test('aac_weather_journey_6_refines_an_ambiguous_search_and_finds_weather', async function aac_weather_journey_6_refines_an_ambiguous_search_and_finds_weather({ session }) {
  await session.page.goto('/');
  await session.page.getByLabel('City').fill('Springfield');
  await session.page.getByLabel('Country').fill('United States');
  await session.page.getByRole('button', { name: 'Search weather' }).click();
  await expect(session.page.getByRole('alert')).toContainText('More than one location matched');

  await session.page.getByLabel('City').fill('Paris');
  await session.page.getByLabel('Country').fill('France');
  await session.page.getByRole('button', { name: 'Search weather' }).click();
  await expect(session.page.getByRole('heading', { name: 'Paris, France' })).toBeVisible();
  await expect(session.page.locator('#temperature')).toHaveText('18.5°C');
});
