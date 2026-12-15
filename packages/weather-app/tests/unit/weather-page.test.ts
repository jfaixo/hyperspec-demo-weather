// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountWeatherPage } from '../../src/application/weather-page';

const page = `
    <h1 id="page-title"></h1><label id="language-label"></label>
    <label id="city-label"></label><label id="country-label"></label>
    <select id="language"><option value="en">English</option><option value="fr">Français</option></select>
    <div id="unit-control"><button id="unit-celsius"></button><button id="unit-fahrenheit"></button></div>
    <form id="weather-form"><input id="city"><input id="country"><button id="submit-button"></button></form>
    <button id="location-button"></button><p id="feedback"></p>
    <section id="weather-result" hidden><h2 id="place"></h2><p id="temperature"></p><p id="weather-state"></p></section>`;

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('mountWeatherPage', () => {
  it('renders state changes and wires the manual, unit, language, and location controls', async () => {
    document.body.innerHTML = page;
    document.querySelector<HTMLSelectElement>('#language')!.value = 'fr';
    document.querySelector<HTMLInputElement>('#city')!.value = 'Stale city';
    document.querySelector<HTMLInputElement>('#country')!.value = 'Stale country';
    let resolveLocation!: (response: Response) => void;
    const pendingLocation = new Promise<Response>((resolve) => {
      resolveLocation = resolve;
    });
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      if (String(input).startsWith('/api/locations')) return pendingLocation;
      return Response.json({ temperatureCelsius: 12.34, weatherCode: 0 });
    });
    vi.stubGlobal('fetch', fetchMock);
    mountWeatherPage(document);

    expect(document.title).toBe('Current Weather');
    expect(document.querySelector<HTMLSelectElement>('#language')?.value).toBe('en');
    expect(document.querySelector<HTMLInputElement>('#city')?.value).toBe('');
    expect(document.querySelector<HTMLInputElement>('#country')?.value).toBe('');
    expect(document.querySelector('#unit-celsius')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('#unit-fahrenheit')?.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('#weather-result')?.hasAttribute('hidden')).toBe(true);

    const city = document.querySelector<HTMLInputElement>('#city')!;
    const country = document.querySelector<HTMLInputElement>('#country')!;
    const form = document.querySelector<HTMLFormElement>('#weather-form')!;
    city.value = 'P';
    country.value = 'France';
    country.dispatchEvent(new Event('input'));
    city.dispatchEvent(new Event('input'));
    const invalidSubmit = new Event('submit', { cancelable: true });
    form.dispatchEvent(invalidSubmit);
    expect(invalidSubmit.defaultPrevented).toBe(true);
    expect(document.querySelector('#feedback')?.getAttribute('role')).toBe('alert');
    expect(fetchMock).not.toHaveBeenCalled();

    city.value = 'Paris';
    city.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(document.querySelector('#feedback')?.getAttribute('role'), document.querySelector('#feedback')?.textContent).toBe('status');
    expect(document.querySelector('#feedback')?.textContent).toBe('Looking up the weather…');
    expect(document.querySelector('#feedback')?.getAttribute('aria-live')).toBe('polite');
    resolveLocation(Response.json({
      location: { name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522 },
    }));

    await vi.waitFor(() => {
      expect(document.querySelector('#weather-result')?.hasAttribute('hidden')).toBe(false);
    });
    expect(document.querySelector('#place')?.textContent).toBe('Paris, France');
    expect(document.querySelector('#temperature')?.textContent).toBe('12.3°C');
    expect(document.querySelector('#weather-state')?.textContent).toBe('Clear');
    expect(document.querySelector('#feedback')?.textContent).toBe('');
    expect(document.querySelector('#feedback')?.hasAttribute('role')).toBe(false);
    expect(document.querySelector('#feedback')?.getAttribute('aria-live')).toBe('polite');

    document.querySelector<HTMLButtonElement>('#unit-fahrenheit')!.click();
    expect(document.querySelector('#temperature')?.textContent).toBe('54.2°F');
    expect(document.querySelector('#unit-celsius')?.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('#unit-fahrenheit')?.getAttribute('aria-pressed')).toBe('true');
    document.querySelector<HTMLButtonElement>('#unit-celsius')!.click();
    expect(document.querySelector('#temperature')?.textContent).toBe('12.3°C');
    expect(document.querySelector('#unit-celsius')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('#unit-fahrenheit')?.getAttribute('aria-pressed')).toBe('false');
    document.querySelector<HTMLButtonElement>('#unit-fahrenheit')!.click();
    const language = document.querySelector<HTMLSelectElement>('#language')!;
    language.value = 'fr';
    language.dispatchEvent(new Event('change'));
    expect(document.documentElement.lang).toBe('fr');
    expect(document.querySelector('#weather-state')?.textContent).toBe('Dégagé');

    document.querySelector<HTMLButtonElement>('#location-button')!.click();
    await vi.waitFor(() => {
      expect(document.querySelector('#feedback')?.getAttribute('role')).toBe('alert');
    });
    expect(document.querySelector('#feedback')?.getAttribute('aria-live')).toBe('assertive');
    expect(document.querySelector('#feedback')?.textContent).toContain('localisation');
    city.value = 'Ottawa';
    city.dispatchEvent(new Event('input'));
    expect(document.querySelector('#feedback')?.textContent).toBe('');
    expect(document.querySelector('#feedback')?.hasAttribute('role')).toBe(false);
    expect(document.querySelector('#feedback')?.getAttribute('aria-live')).toBe('polite');
  });
});
