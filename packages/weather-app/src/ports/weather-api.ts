export type WeatherApiLanguage = 'en' | 'fr';

export interface CountryEntry {
  code: string;
  englishName: string;
  frenchName: string;
}

export interface CountryCatalogPort {
  listCountries(): readonly CountryEntry[];
}

export interface GeocodingQuery {
  city: string;
  countryCode: string;
  language: WeatherApiLanguage;
}

export interface WeatherQuery {
  latitude: number;
  longitude: number;
}

export interface WeatherProviderPort {
  searchLocations(query: GeocodingQuery): Promise<unknown>;
  getCurrentWeather(query: WeatherQuery): Promise<unknown>;
}

export type FetchPort = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;
