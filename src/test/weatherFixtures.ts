import type { Location } from '../types/weather'

export const johor: Location = { city: 'Johor Bahru', countryCode: 'MY', state: 'Johor', latitude: 1.4927, longitude: 103.7414 }
export const singapore: Location = { city: 'Singapore', countryCode: 'SG', latitude: 1.2897, longitude: 103.8501 }
/** A different town for every id, because the history keeps one record per place. */
export const town = (id: string | number): Location => {
  const place = [...String(id)].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 800, 7)
  return { city: `Town ${id}`, countryCode: 'MY', latitude: place / 10, longitude: 100 }
}
export const locationPayload = (location: Location) => ({
  name: location.city, country: location.countryCode, state: location.state, lat: location.latitude, lon: location.longitude,
})
const OBSERVED = 1_791_000_000 // Saturday 2026-10-03, 12:00 in Johor Bahru.
/** Five days of 3-hour steps: a cloudy start, then rain, thunder, sun and mist. */
export const fullForecast = () => ({
  list: Array.from({ length: 40 }, (_, step) => {
    const day = Math.floor((step * 3 + 12) / 24)
    return {
      dt: OBSERVED + step * 10_800, pop: day * .2, wind: { speed: 3 + day },
      main: { temp: 27 - day, feels_like: 29 - day, temp_min: 25 - day, temp_max: 29 - day, humidity: 80 },
      weather: [{ main: ['Clouds', 'Rain', 'Thunderstorm', 'Clear', 'Haze'][day] ?? 'Clear' }],
    }
  }),
})
export const fullWeather = () => ({
  main: { temp: 28.6, feels_like: 32.4, temp_min: 26.2, temp_max: 30.1, humidity: 82 },
  wind: { speed: 4.1 },
  weather: [{ main: 'Clouds', description: 'overcast clouds', icon: '04d' }],
  sys: { sunrise: OBSERVED - 5 * 3_600, sunset: OBSERVED + 7 * 3_600 }, // 07:00 and 19:00
  dt: OBSERVED,
  timezone: 28_800,
  forecast: fullForecast(),
})

export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
