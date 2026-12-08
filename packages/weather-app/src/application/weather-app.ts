import {
  createCurrentWeatherResult,
  getLocalizedWeatherState,
  type CurrentWeatherObservationDomainEntity,
  type LocationCoordinatesDomainValue,
  type NamedLocationDomainEntity,
  type WeatherLanguage,
} from '../domain/weather.js';
import {
  WeatherAppPortError,
  type BrowserGeolocationPort,
  type WeatherAppLocationLookupPort,
  type WeatherAppWeatherLookupPort,
} from '../ports/weather-app.js';

export type WeatherAppUnit = 'celsius' | 'fahrenheit';
export type WeatherAppErrorCode =
  | 'invalid_input'
  | 'not_found'
  | 'ambiguous_location'
  | 'permission_denied'
  | 'geolocation_unavailable'
  | 'geolocation_timeout'
  | 'geolocation_unsupported'
  | 'request_failed';

export interface WeatherAppDependencies {
  locationLookup: WeatherAppLocationLookupPort;
  weatherLookup: WeatherAppWeatherLookupPort;
  geolocation: BrowserGeolocationPort;
}

export interface WeatherAppLabels {
  title: string;
  city: string;
  country: string;
  submit: string;
  currentLocation: string;
  language: string;
  units: string;
  celsius: string;
  fahrenheit: string;
  loading: string;
}

export interface WeatherAppState {
  city: string;
  country: string;
  language: WeatherLanguage;
  unit: WeatherAppUnit;
  loading: boolean;
  labels: WeatherAppLabels;
  result: null | {
    city?: string;
    country?: string;
    place: string;
    temperatureCelsius: number;
    temperature: string;
    temperatureUnit: '°C' | '°F';
    weatherState: string;
  };
  error: null | { code: WeatherAppErrorCode; message: string };
}

export interface WeatherApp {
  getState(): WeatherAppState;
  subscribe(listener: (state: WeatherAppState) => void): () => void;
  setManualInput(field: 'city' | 'country', value: string): void;
  submitManualLookup(): Promise<void>;
  useCurrentLocation(): Promise<void>;
  setUnit(unit: WeatherAppUnit): void;
  setLanguage(language: WeatherLanguage): void;
}

type WeatherAppLocation = NamedLocationDomainEntity | {
  kind: 'browser';
  coordinates: LocationCoordinatesDomainValue;
};

interface WeatherLookupTarget {
  location: WeatherAppLocation;
  coordinates: LocationCoordinatesDomainValue;
}

const LABELS: Record<WeatherLanguage, WeatherAppLabels> = {
  en: {
    title: 'Current Weather',
    city: 'City',
    country: 'Country',
    submit: 'Search weather',
    currentLocation: 'Use my location',
    language: 'Language',
    units: 'Temperature units',
    celsius: 'Celsius',
    fahrenheit: 'Fahrenheit',
    loading: 'Looking up the weather…',
  },
  fr: {
    title: 'Météo actuelle',
    city: 'Ville',
    country: 'Pays',
    submit: 'Rechercher la météo',
    currentLocation: 'Utiliser ma position',
    language: 'Langue',
    units: 'Unités de température',
    celsius: 'Celsius',
    fahrenheit: 'Fahrenheit',
    loading: 'Recherche de la météo…',
  },
};

const ERROR_MESSAGES: Record<WeatherLanguage, Record<WeatherAppErrorCode, string>> = {
  en: {
    invalid_input: 'Enter a city with at least two characters and a recognized country, without commas.',
    not_found: 'No matching location was found. Check the city and country and try again.',
    ambiguous_location: 'More than one location matched. Refine the city or country and try again.',
    permission_denied: 'Location permission was denied. You can search by city and country instead.',
    geolocation_unavailable: 'Your location is unavailable. You can search by city and country instead.',
    geolocation_timeout: 'The location request timed out. You can search by city and country instead.',
    geolocation_unsupported: 'Location is not supported. You can search by city and country instead.',
    request_failed: 'Weather could not be loaded. Please try again.',
  },
  fr: {
    invalid_input: 'Saisissez une ville d’au moins deux caractères et un pays reconnu, sans virgule.',
    not_found: 'Aucun lieu correspondant. Vérifiez la ville et le pays, puis réessayez.',
    ambiguous_location: 'Plusieurs lieux correspondent. Précisez la ville ou le pays, puis réessayez.',
    permission_denied: 'L’autorisation de localisation a été refusée. Vous pouvez rechercher une ville et un pays.',
    geolocation_unavailable: 'Votre position est indisponible. Vous pouvez rechercher une ville et un pays.',
    geolocation_timeout: 'La demande de localisation a expiré. Vous pouvez rechercher une ville et un pays.',
    geolocation_unsupported: 'La localisation n’est pas prise en charge. Vous pouvez rechercher une ville et un pays.',
    request_failed: 'La météo n’a pas pu être chargée. Réessayez.',
  },
};

function toAppErrorCode(error: unknown): WeatherAppErrorCode {
  if (!(error instanceof WeatherAppPortError)) return 'request_failed';
  switch (error.code) {
    case 'invalid_request':
      return 'invalid_input';
    case 'location_not_found':
      return 'not_found';
    case 'ambiguous_location':
    case 'permission_denied':
    case 'geolocation_unavailable':
    case 'geolocation_timeout':
    case 'geolocation_unsupported':
      return error.code;
    case 'provider_failure':
    case 'network_failure':
      return 'request_failed';
  }
}

function validManualInput(city: string, country: string): boolean {
  return Array.from(city).length >= 2
    && country.length > 0
    && !city.includes(',')
    && !country.includes(',');
}

export function createWeatherApp(dependencies: WeatherAppDependencies): WeatherApp {
  let city = '';
  let country = '';
  let language: WeatherLanguage = 'en';
  let unit: WeatherAppUnit = 'celsius';
  let loading = false;
  let result: {
    location: WeatherAppLocation;
    observation: CurrentWeatherObservationDomainEntity;
  } | null = null;
  let errorCode: WeatherAppErrorCode | null = null;
  let requestId = 0;
  const listeners = new Set<(state: WeatherAppState) => void>();

  function getState(): WeatherAppState {
    const appResult = result
      ? createCurrentWeatherResult(result.location, result.observation, language)
      : null;
    const temperatureCelsius = appResult?.temperatureCelsius;
    const fahrenheit = temperatureCelsius === undefined
      ? undefined
      : temperatureCelsius * 9 / 5 + 32;
    const displayedTemperature = unit === 'celsius' ? temperatureCelsius : fahrenheit;
    return {
      city,
      country,
      language,
      unit,
      loading,
      labels: LABELS[language],
      result: appResult && displayedTemperature !== undefined
        ? {
            ...(appResult.locationDisplay.kind === 'named'
              ? { city: appResult.locationDisplay.city, country: appResult.locationDisplay.country }
              : {}),
            place: appResult.locationDisplay.kind === 'named'
              ? `${appResult.locationDisplay.city}, ${appResult.locationDisplay.country}`
              : appResult.locationDisplay.label,
            temperatureCelsius: appResult.temperatureCelsius,
            temperature: displayedTemperature.toFixed(1),
            temperatureUnit: unit === 'celsius' ? '°C' : '°F',
            weatherState: getLocalizedWeatherState(
              result?.observation.current.weatherCode,
              language,
            ),
          }
        : null,
      error: errorCode
        ? { code: errorCode, message: ERROR_MESSAGES[language][errorCode] }
        : null,
    };
  }

  function notify(): void {
    const state = getState();
    for (const listener of listeners) listener(state);
  }

  async function lookup(
    findCoordinatesAndLocation: () => Promise<WeatherLookupTarget>,
  ): Promise<void> {
    const activeRequest = ++requestId;
    loading = true;
    result = null;
    errorCode = null;
    notify();
    try {
      const { location, coordinates } = await findCoordinatesAndLocation();
      if (activeRequest !== requestId) return;
      const observation = await dependencies.weatherLookup.getCurrentWeather(coordinates);
      if (activeRequest !== requestId) return;
      result = { location, observation };
      loading = false;
      notify();
    } catch (error) {
      if (activeRequest !== requestId) return;
      errorCode = toAppErrorCode(error);
      loading = false;
      notify();
    }
  }

  return {
    getState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setManualInput(field, value) {
      if (field === 'city') city = value;
      else country = value;
      errorCode = null;
      notify();
    },
    async submitManualLookup() {
      const normalizedCity = city.trim();
      const normalizedCountry = country.trim();
      if (!validManualInput(normalizedCity, normalizedCountry)) {
        requestId += 1;
        loading = false;
        result = null;
        errorCode = 'invalid_input';
        notify();
        return;
      }
      await lookup(async () => {
        const location = await dependencies.locationLookup.findLocation(
          normalizedCity,
          normalizedCountry,
          language,
        );
        return { location, coordinates: location.coordinates };
      });
    },
    async useCurrentLocation() {
      await lookup(async () => {
        const coordinates = await dependencies.geolocation.getCurrentPosition({ timeout: 10_000 });
        return {
          location: { kind: 'browser', coordinates },
          coordinates,
        };
      });
    },
    setUnit(nextUnit) {
      unit = nextUnit;
      notify();
    },
    setLanguage(nextLanguage) {
      language = nextLanguage;
      notify();
    },
  };
}
