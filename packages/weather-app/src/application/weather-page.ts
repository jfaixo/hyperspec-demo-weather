import { createBrowserGeolocationPort } from '../adapters/browser-geolocation.js';
import { createWeatherAppApiClient } from '../adapters/weather-app-api-client.js';
import { createWeatherApp } from './weather-app.js';

export function mountWeatherPage(documentRef: Document = document): void {
  const apiClient = createWeatherAppApiClient((input) => fetch(input));
  const weatherApp = createWeatherApp({
    locationLookup: apiClient,
    weatherLookup: apiClient,
    geolocation: createBrowserGeolocationPort(),
  });

  const form = documentRef.querySelector<HTMLFormElement>('#weather-form')!;
  const cityInput = documentRef.querySelector<HTMLInputElement>('#city')!;
  const countryInput = documentRef.querySelector<HTMLInputElement>('#country')!;
  const languageSelect = documentRef.querySelector<HTMLSelectElement>('#language')!;
  const feedback = documentRef.querySelector<HTMLParagraphElement>('#feedback')!;
  const result = documentRef.querySelector<HTMLElement>('#weather-result')!;
  const pageTitle = documentRef.querySelector<HTMLHeadingElement>('#page-title')!;
  const cityLabel = documentRef.querySelector<HTMLLabelElement>('#city-label')!;
  const countryLabel = documentRef.querySelector<HTMLLabelElement>('#country-label')!;
  const languageLabel = documentRef.querySelector<HTMLLabelElement>('#language-label')!;
  const submitButton = documentRef.querySelector<HTMLButtonElement>('#submit-button')!;
  const locationButton = documentRef.querySelector<HTMLButtonElement>('#location-button')!;
  const unitControl = documentRef.querySelector<HTMLDivElement>('#unit-control')!;
  const celsiusButton = documentRef.querySelector<HTMLButtonElement>('#unit-celsius')!;
  const fahrenheitButton = documentRef.querySelector<HTMLButtonElement>('#unit-fahrenheit')!;
  const place = documentRef.querySelector<HTMLHeadingElement>('#place')!;
  const temperature = documentRef.querySelector<HTMLParagraphElement>('#temperature')!;
  const weatherState = documentRef.querySelector<HTMLParagraphElement>('#weather-state')!;

  function render(): void {
    const state = weatherApp.getState();
    documentRef.documentElement.lang = state.language;
    documentRef.title = state.labels.title;
    pageTitle.textContent = state.labels.title;
    cityLabel.textContent = state.labels.city;
    countryLabel.textContent = state.labels.country;
    languageLabel.textContent = state.labels.language;
    languageSelect.setAttribute('aria-label', state.labels.language);
    submitButton.textContent = state.labels.submit;
    locationButton.textContent = state.labels.currentLocation;
    unitControl.setAttribute('aria-label', state.labels.units);
    celsiusButton.textContent = state.labels.celsius;
    fahrenheitButton.textContent = state.labels.fahrenheit;
    languageSelect.value = state.language;
    cityInput.value = state.city;
    countryInput.value = state.country;
    celsiusButton.setAttribute('aria-pressed', String(state.unit === 'celsius'));
    fahrenheitButton.setAttribute('aria-pressed', String(state.unit === 'fahrenheit'));

    if (state.loading) {
      feedback.textContent = state.labels.loading;
      feedback.setAttribute('role', 'status');
      feedback.setAttribute('aria-live', 'polite');
    } else if (state.error) {
      feedback.textContent = state.error.message;
      feedback.setAttribute('role', 'alert');
      feedback.setAttribute('aria-live', 'assertive');
    } else {
      feedback.textContent = '';
      feedback.removeAttribute('role');
      feedback.setAttribute('aria-live', 'polite');
    }

    result.hidden = state.result === null;
    if (state.result) {
      place.textContent = state.result.place;
      temperature.textContent = `${state.result.temperature}${state.result.temperatureUnit}`;
      weatherState.textContent = state.result.weatherState;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void weatherApp.submitManualLookup();
  });
  cityInput.addEventListener('input', () => weatherApp.setManualInput('city', cityInput.value));
  countryInput.addEventListener('input', () => weatherApp.setManualInput('country', countryInput.value));
  locationButton.addEventListener('click', () => void weatherApp.useCurrentLocation());
  celsiusButton.addEventListener('click', () => weatherApp.setUnit('celsius'));
  fahrenheitButton.addEventListener('click', () => weatherApp.setUnit('fahrenheit'));
  languageSelect.addEventListener('change', () => {
    weatherApp.setLanguage(languageSelect.value as 'en' | 'fr');
  });

  weatherApp.subscribe(render);
  render();
}
