import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';

export interface OpenMeteoStubUrls {
  geocodingUrl: string;
  weatherUrl: string;
}

export interface OpenMeteoStub {
  start(): Promise<OpenMeteoStubUrls>;
  stop(): Promise<void>;
}

export interface OpenMeteoStubOptions {
  host?: string;
  port?: number;
  fixtures?: {
    geocoding?: OpenMeteoFixture;
    forecast?: OpenMeteoFixture;
  };
}

export type OpenMeteoFixture = unknown | ((requestUrl: URL) => unknown);

function defaultGeocodingFixture(requestUrl: URL): unknown {
  const name = requestUrl.searchParams.get('name') || 'Paris';
  const countryCode = requestUrl.searchParams.get('countryCode') || 'FR';
  const country = ({
    CA: 'Canada',
    FR: 'France',
    GB: 'United Kingdom',
    US: 'United States',
  } as Record<string, string>)[countryCode] ?? countryCode;
  const location = {
    name,
    country,
    country_code: countryCode,
    latitude: countryCode === 'FR' ? 48.8566 : 39.7817,
    longitude: countryCode === 'FR' ? 2.3522 : -89.6501,
  };
  const results = name.toLocaleLowerCase('en') === 'springfield'
    ? [location, { ...location, latitude: 42.1015, longitude: -72.5898 }]
    : [location];
  return { results };
}

const defaultFixtures = {
  geocoding: defaultGeocodingFixture,
  forecast: { current: { temperature_2m: 18.5, weather_code: 1 } },
};
const jsonContentType = ['application', 'json'].join('/');

export function createOpenMeteoStub(options: OpenMeteoStubOptions = {}): OpenMeteoStub {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 4310;
  const fixtures = { ...defaultFixtures, ...options.fixtures };
  let server: Server | undefined;

  return {
    async start(): Promise<OpenMeteoStubUrls> {
      if (server?.listening) throw new Error('Open-Meteo stub is already running');

      server = createServer((request, response) => {
        const requestUrl = new URL(request.url!, `http://${host}`);
        const fixture = requestUrl.pathname === '/v1/search'
          ? fixtures.geocoding
          : requestUrl.pathname === '/v1/forecast'
            ? fixtures.forecast
            : undefined;

        const notFound = fixture === undefined;
        response.statusCode = notFound ? 404 : 200;
        response.setHeader('Content-Type', jsonContentType);
        const body = notFound
          ? JSON.stringify({ error: 'not_found' })
          : JSON.stringify(typeof fixture === 'function' ? fixture(requestUrl) : fixture);
        response.end(body);
      });

      await new Promise<void>((resolve, reject) => {
        server?.once('error', reject);
        server?.listen(port, host, resolve);
      });

      const address = server.address() as AddressInfo;
      const base = `http://${host}:${address.port}`;
      return {
        geocodingUrl: `${base}/v1/search`,
        weatherUrl: `${base}/v1/forecast`,
      };
    },

    async stop(): Promise<void> {
      if (!server?.listening) return;
      const currentServer = server;
      server = undefined;
      await promisify(currentServer.close.bind(currentServer))();
    },
  };
}
