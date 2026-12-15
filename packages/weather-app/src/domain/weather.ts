export type WeatherLanguage = 'en' | 'fr';

export interface LocationCoordinatesDomainValue {
  latitude: number;
  longitude: number;
}

export interface NamedLocationDomainEntity {
  kind: 'named';
  city: string;
  country: string;
  coordinates: LocationCoordinatesDomainValue;
}

export interface BrowserLocationDomainEntity {
  kind: 'browser';
  coordinates: LocationCoordinatesDomainValue;
}

export type WeatherLocationDomainEntity =
  | NamedLocationDomainEntity
  | BrowserLocationDomainEntity;

export type NamedLocationResolutionDomainValue =
  | { kind: 'not-found' }
  | { kind: 'resolved'; location: NamedLocationDomainEntity }
  | { kind: 'ambiguous'; candidates: readonly NamedLocationDomainEntity[] };

export interface CurrentWeatherObservationDomainEntity {
  current: {
    temperatureCelsius: number;
    weatherCode?: number | null;
  };
}

export interface CurrentWeatherSourcePort {
  getCurrentWeather(
    coordinates: LocationCoordinatesDomainValue,
  ): Promise<CurrentWeatherObservationDomainEntity>;
}

export type WeatherLocationDisplayDomainValue =
  | { kind: 'named'; city: string; country: string }
  | { kind: 'browser'; label: string };

export interface CurrentWeatherResultDomainEntity {
  location: WeatherLocationDomainEntity;
  locationDisplay: WeatherLocationDisplayDomainValue;
  temperatureCelsius: number;
  weatherState: string;
}

const WEATHER_STATE_LABELS: Record<number, { en: string; fr: string }> = {
  0: { en: 'Clear', fr: 'Dégagé' },
  1: { en: 'Cloudy', fr: 'Nuageux' },
  2: { en: 'Cloudy', fr: 'Nuageux' },
  3: { en: 'Cloudy', fr: 'Nuageux' },
  45: { en: 'Fog', fr: 'Brouillard' },
  48: { en: 'Fog', fr: 'Brouillard' },
  51: { en: 'Drizzle', fr: 'Bruine' },
  53: { en: 'Drizzle', fr: 'Bruine' },
  55: { en: 'Drizzle', fr: 'Bruine' },
  56: { en: 'Drizzle', fr: 'Bruine' },
  57: { en: 'Drizzle', fr: 'Bruine' },
  61: { en: 'Rain', fr: 'Pluie' },
  63: { en: 'Rain', fr: 'Pluie' },
  65: { en: 'Rain', fr: 'Pluie' },
  66: { en: 'Rain', fr: 'Pluie' },
  67: { en: 'Rain', fr: 'Pluie' },
  71: { en: 'Snow', fr: 'Neige' },
  73: { en: 'Snow', fr: 'Neige' },
  75: { en: 'Snow', fr: 'Neige' },
  77: { en: 'Snow', fr: 'Neige' },
  80: { en: 'Rain showers', fr: 'Averses de pluie' },
  81: { en: 'Rain showers', fr: 'Averses de pluie' },
  82: { en: 'Rain showers', fr: 'Averses de pluie' },
  85: { en: 'Snow showers', fr: 'Averses de neige' },
  86: { en: 'Snow showers', fr: 'Averses de neige' },
  95: { en: 'Thunderstorm', fr: 'Orage' },
  96: { en: 'Thunderstorm', fr: 'Orage' },
  99: { en: 'Thunderstorm', fr: 'Orage' },
};

const UNKNOWN_WEATHER_STATE_LABELS: Record<WeatherLanguage, string> = {
  en: 'Unknown weather',
  fr: 'État météo inconnu',
};

export function resolveNamedLocation(
  candidates: readonly NamedLocationDomainEntity[],
): NamedLocationResolutionDomainValue {
  if (candidates.length === 0) {
    return { kind: 'not-found' };
  }

  if (candidates.length === 1) {
    return { kind: 'resolved', location: candidates[0] };
  }

  return { kind: 'ambiguous', candidates: [...candidates] };
}

export function getLocalizedWeatherState(
  weatherCode: number | null | undefined,
  language: WeatherLanguage,
): string {
  if (weatherCode === null || weatherCode === undefined || !Number.isInteger(weatherCode)) {
    return UNKNOWN_WEATHER_STATE_LABELS[language];
  }

  return WEATHER_STATE_LABELS[weatherCode]?.[language] ?? UNKNOWN_WEATHER_STATE_LABELS[language];
}

export function createCurrentWeatherResult(
  location: WeatherLocationDomainEntity,
  observation: CurrentWeatherObservationDomainEntity,
  language: WeatherLanguage,
): CurrentWeatherResultDomainEntity {
  return {
    location,
    locationDisplay: location.kind === 'named'
      ? { kind: 'named', city: location.city, country: location.country }
      : {
          kind: 'browser',
          label: language === 'en' ? 'Current location' : 'Position actuelle',
        },
    temperatureCelsius: observation.current.temperatureCelsius,
    weatherState: getLocalizedWeatherState(observation.current.weatherCode, language),
  };
}
