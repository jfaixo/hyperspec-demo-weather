import { test, expect } from './fixtures';

// Specification: specs/02-components/weather-app/spec.md#aac-weather-app-15.
test('aac_weather_app_15_keeps_labeled_controls_keyboard_accessible_and_feedback_announced', async function aac_weather_app_15_keeps_labeled_controls_keyboard_accessible_and_feedback_announced({ session }) {
  await session.page.goto('/');
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 1280, height: 800 },
  ]) {
    await session.page.setViewportSize(viewport);
    await expect(session.page.getByRole('button', { name: 'Celsius' })).toBeVisible();
    await expect(session.page.getByRole('button', { name: 'Celsius' })).toHaveAttribute('aria-pressed', 'true');
    await expect(session.page.getByLabel('City')).toBeVisible();
    await expect(session.page.getByLabel('Country')).toBeVisible();
    await expect(session.page.getByLabel('Language')).toBeVisible();
    const header = await session.page.locator('main > header').boundingBox();
    const units = await session.page.locator('#unit-control').boundingBox();
    expect(header && units && Math.abs(header.x + header.width - units.x - units.width) <= 1).toBe(true);
    const overflow = await session.page.evaluate(() => ({
      documentWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      elements: [...document.querySelectorAll('body *')]
        .map((element) => ({ element, bounds: element.getBoundingClientRect() }))
        .filter(({ bounds }) => bounds.right > document.documentElement.clientWidth + 1)
        .map(({ element, bounds }) => `${element.tagName.toLowerCase()}#${element.id}: ${bounds.right}`),
    }));
    expect(overflow).toEqual({ documentWidth: viewport.width, scrollWidth: viewport.width, elements: [] });

    const fahrenheit = session.page.getByRole('button', { name: 'Fahrenheit' });
    await fahrenheit.focus();
    await session.page.keyboard.press('Enter');
    await expect(fahrenheit).toHaveAttribute('aria-pressed', 'true');
    const celsius = session.page.getByRole('button', { name: 'Celsius' });
    await celsius.focus();
    await session.page.keyboard.press('Space');
    await expect(celsius).toHaveAttribute('aria-pressed', 'true');

    const language = session.page.getByLabel('Language');
    await language.focus();
    await session.page.keyboard.press('ArrowDown');
    await session.page.keyboard.press('Enter');
    await expect(session.page.getByRole('heading', { name: 'Météo actuelle' })).toBeVisible();
    await session.page.keyboard.press('ArrowUp');
    await session.page.keyboard.press('Enter');
    await expect(session.page.getByRole('heading', { name: 'Current Weather' })).toBeVisible();
  }

  const locationButton = session.page.getByRole('button', { name: 'Use my location' });
  await locationButton.focus();
  await session.page.keyboard.press('Space');
  await expect(session.page.getByRole('alert')).toContainText('permission was denied');

  await session.page.getByLabel('City').focus();
  await session.page.keyboard.insertText('P');
  await session.page.getByLabel('Country').focus();
  await session.page.keyboard.insertText('France');
  await session.page.getByRole('button', { name: 'Search weather' }).focus();
  await session.page.keyboard.press('Enter');
  const alert = session.page.getByRole('alert');
  await expect(alert).toContainText('at least two characters');
  await expect(alert).toHaveAttribute('aria-live', 'assertive');
});
