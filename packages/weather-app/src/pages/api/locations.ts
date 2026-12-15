import type { APIRoute } from 'astro';
import { createOpenMeteoProvider } from '../../adapters/open-meteo-provider';
import { isoCountryCatalog } from '../../adapters/iso-country-catalog';
import { createWeatherApi } from '../../api/weather-api';

const api = createWeatherApi(
  createOpenMeteoProvider((input, init) => globalThis.fetch(input, init)),
  isoCountryCatalog,
);

export const GET: APIRoute = ({ request }) => api.getLocations(request);
