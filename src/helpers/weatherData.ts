import { getAlpha2Codes } from 'i18n-iso-countries'
import { invalidResponse, WeatherError } from '../services/errors'
import type { Location, Weather } from '../types/weather'
import type { Sun } from './daylight'
import { parseDays } from './forecast'
import { finite, record, text } from './json'

const codes = new Set(Object.keys(getAlpha2Codes()))

export function validLocation(location: Location): boolean {
  return Boolean(text(location.city)) && codes.has(location.countryCode)
    && finite(location.latitude) && Math.abs(location.latitude) <= 90
    && finite(location.longitude) && Math.abs(location.longitude) <= 180
}

/** Search and "my location" can place the same city a few kilometres apart. */
export const samePlace = (a: Location, b: Location) => a.city === b.city && a.countryCode === b.countryCode
  && Math.abs(a.latitude - b.latitude) < .1 && Math.abs(a.longitude - b.longitude) < .1

export function parseLocations(payload: unknown, requestedCountry?: string): Location[] {
  if (!Array.isArray(payload)) throw invalidResponse()
  if (payload.length === 0) throw new WeatherError('No matching location found. Check the city and country and try again.')
  const valid: Location[] = []
  const seen = new Set<string>()
  for (const item of payload) {
    const data = record(item)
    const city = text(data.name)
    const countryCode = text(data.country)?.toUpperCase()
    if (!city || !countryCode || !finite(data.lat) || !finite(data.lon)) continue
    const state = text(data.state)
    // OpenWeather may list several spellings, separated by semicolons.
    const cityZh = text(text(record(data.local_names).zh)?.split(';')[0])
    const location: Location = {
      city, countryCode, latitude: data.lat, longitude: data.lon, ...(cityZh ? { cityZh } : {}), ...(state ? { state } : {}),
    }
    if (!validLocation(location)) continue
    const key = `${countryCode}:${data.lat}:${data.lon}`
    if (!seen.has(key)) {
      valid.push(location)
      seen.add(key)
    }
  }
  if (!valid.length) throw invalidResponse()
  const matches = requestedCountry ? valid.filter((location) => location.countryCode === requestedCountry) : valid
  if (!matches.length) throw new WeatherError('No matching location found in the requested country. Check the city and country.')
  return matches
}

export function formatObservation(timestamp: unknown, offset: unknown):
  Pick<Weather, 'observedAt' | 'utcOffset' | 'observation' | 'observationDisplay'> {
  const observedAt = finite(timestamp) && Number.isInteger(timestamp) && Number.isFinite(new Date(timestamp * 1000).getTime()) ? timestamp : null
  // OpenWeather specifies seconds from UTC; accept civil offsets from UTC-12 to UTC+14.
  const utcOffset = finite(offset) && Number.isInteger(offset) && offset >= -43_200 && offset <= 50_400 ? offset : null
  if (observedAt === null) return { observedAt, utcOffset, observation: null, observationDisplay: null }
  const format = (seconds: number) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    }).formatToParts(new Date(seconds * 1000)).map(({ type, value }) => [type, value]))
    return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod?.toLowerCase()}`
  }
  try {
    if (utcOffset !== null) {
      const absolute = Math.abs(utcOffset)
      const hours = String(Math.floor(absolute / 3600)).padStart(2, '0')
      const minutes = String(Math.floor(absolute % 3600 / 60)).padStart(2, '0')
      const seconds = absolute % 60
      const label = utcOffset === 0 ? 'UTC' : `UTC${utcOffset < 0 ? '-' : '+'}${hours}:${minutes}${seconds ? `:${String(seconds).padStart(2, '0')}` : ''}`
      const observationDisplay = format(observedAt + utcOffset)
      return { observedAt, utcOffset, observation: `${observationDisplay} (${label})`, observationDisplay }
    }
  } catch { /* Fall back to explicit UTC when local conversion cannot be formatted. */ }
  try {
    const observation = `${format(observedAt)} (UTC)`
    return { observedAt, utcOffset: null, observation, observationDisplay: observation }
  } catch {
    return { observedAt, utcOffset: null, observation: null, observationDisplay: null }
  }
}

function parseSun(payload: Record<string, unknown>): Sun | null {
  const { sunrise, sunset } = record(payload.sys)
  // Near the poles the sun may not rise or set for months; OpenWeather then sends zeros.
  return finite(sunrise) && finite(sunset) && sunrise > 0 && sunset > sunrise && sunset - sunrise < 86_400
    ? { sunrise, sunset } : null
}

export function parseWeather(payload: unknown, location: Location): Weather {
  const data = record(payload)
  const main = record(data.main)
  const conditions = Array.isArray(data.weather) ? record(data.weather[0]) : {}
  const category = text(conditions.main)
  if (!validLocation(location) || !finite(main.temp) || !category) throw invalidResponse()
  let minimum = finite(main.temp_min) ? main.temp_min : null
  let maximum = finite(main.temp_max) ? main.temp_max : null
  if (minimum !== null && maximum !== null && maximum < minimum) minimum = maximum = null
  const humidity = finite(main.humidity) && main.humidity >= 0 && main.humidity <= 100 ? main.humidity : null
  const observation = formatObservation(data.dt, data.timezone)
  const days = parseDays(data, {
    category, humidity, minimum, maximum, temperature: main.temp,
    observedAt: observation.observedAt, utcOffset: observation.utcOffset,
  })
  return {
    location, temperature: main.temp, category, humidity, minimum, maximum, ...observation, days, sun: parseSun(data),
    partial: humidity === null || minimum === null || maximum === null || days.length < 2
      || observation.observation === null || observation.utcOffset === null,
  }
}

/** A clock time at the location, such as 7:17 am. */
export function formatClock(time: number, utcOffset: number): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date((time + utcOffset) * 1000)).toLowerCase()
}

export function formatTemperature(value: number | null): string {
  return value === null ? 'N/A' : `${Math.round(value)}°C`
}
