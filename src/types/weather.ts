export type Location = {
  city: string
  /** Simplified Chinese name, when OpenWeather knows one. */
  cityZh?: string
  countryCode: string
  state?: string
  latitude: number
  longitude: number
}

/** What the studio can draw. Every OpenWeather category maps to one of these. */
export type Sky = 'clear' | 'clouds' | 'rain' | 'thunder' | 'snow' | 'mist'

export type Hour = {
  /** Unix seconds. */
  time: number
  sky: Sky
  category: string
  temperature: number
  /** Chance of rain or snow, in percent. */
  rainChance: number | null
}

/** One column of the forecast. The first one describes today. */
export type Day = {
  /** Local calendar date at the location, as YYYY-MM-DD. */
  date: string
  sky: Sky
  category: string
  temperature: number
  feelsLike: number | null
  minimum: number | null
  maximum: number | null
  humidity: number | null
  /** Metres per second. */
  wind: number | null
  /** Highest chance of rain or snow, in percent. */
  rainChance: number | null
  /** The whole local day, or what is left of today. Empty without a forecast. */
  hours: Hour[]
}

export type Weather = {
  location: Location
  temperature: number
  category: string
  humidity: number | null
  minimum: number | null
  maximum: number | null
  observedAt: number | null
  utcOffset: number | null
  /** Today's sunrise and sunset, in Unix seconds. Null where the sun does not rise or set today. */
  sun: { sunrise: number; sunset: number } | null
  observation: string | null
  observationDisplay: string | null
  days: [Day, ...Day[]]
  partial: boolean
}
