import type {
  CurrentWeatherObservationDomainEntity,
  LocationCoordinatesDomainValue,
  NamedLocationDomainEntity,
  WeatherLanguage,
} from '../domain/weather.js';

export interface WeatherAppLocationLookupPort {
  findLocation(
    city: string,
    country: string,
    language: WeatherLanguage,
  ): Promise<NamedLocationDomainEntity>;
}

export interface WeatherAppWeatherLookupPort {
  getCurrentWeather(
    coordinates: LocationCoordinatesDomainValue,
  ): Promise<CurrentWeatherObservationDomainEntity>;
}

export interface BrowserGeolocationPort {
  getCurrentPosition(options: { timeout: number }): Promise<LocationCoordinatesDomainValue>;
}

export interface WeatherAppApiClientPort
  extends WeatherAppLocationLookupPort, WeatherAppWeatherLookupPort {}

export type WeatherAppPortErrorCode =
  | 'invalid_request'
  | 'location_not_found'
  | 'ambiguous_location'
  | 'provider_failure'
  | 'network_failure'
  | 'permission_denied'
  | 'geolocation_unavailable'
  | 'geolocation_timeout'
  | 'geolocation_unsupported';

export class WeatherAppPortError extends Error {
  constructor(readonly code: WeatherAppPortErrorCode) {
    super(code);
    this.name = 'WeatherAppPortError';
  }
}
