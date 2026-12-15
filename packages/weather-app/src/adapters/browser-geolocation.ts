import type { LocationCoordinatesDomainValue } from '../domain/weather.js';
import {
  WeatherAppPortError,
  type BrowserGeolocationPort,
} from '../ports/weather-app.js';

interface BrowserGeolocationPosition {
  coords: LocationCoordinatesDomainValue;
}

interface BrowserGeolocationError {
  code: number;
}

interface BrowserGeolocationApi {
  getCurrentPosition(
    success: (position: BrowserGeolocationPosition) => void,
    failure: (error: BrowserGeolocationError) => void,
    options: { timeout: number },
  ): void;
}

function geolocationError(code: number): WeatherAppPortError {
  if (code === 1) return new WeatherAppPortError('permission_denied');
  if (code === 3) return new WeatherAppPortError('geolocation_timeout');
  return new WeatherAppPortError('geolocation_unavailable');
}

export function createBrowserGeolocationPort(
  browserGeolocation: BrowserGeolocationApi | undefined = (
    typeof navigator === 'undefined' ? undefined : navigator.geolocation
  ),
): BrowserGeolocationPort {
  return {
    getCurrentPosition({ timeout }) {
      if (!browserGeolocation) {
        return Promise.reject(new WeatherAppPortError('geolocation_unsupported'));
      }
      return new Promise((resolve, reject) => {
        browserGeolocation.getCurrentPosition(
          ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
          ({ code }) => reject(geolocationError(code)),
          { timeout },
        );
      });
    },
  };
}
