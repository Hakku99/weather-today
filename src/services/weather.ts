import type { SearchQuery } from '../helpers/parseSearchQuery'
import { parseLocations, parseWeather, validLocation } from '../helpers/weatherData'
import type { Location, Weather } from '../types/weather'
import { invalidResponse, RequestCancelled, responseError, WeatherError } from './errors'

export type WeatherService = {
  findLocations: (query: SearchQuery, signal: AbortSignal) => Promise<Location[]>
  getWeather: (location: Location, signal: AbortSignal) => Promise<Weather>
}

type ServiceOptions = { fetcher?: typeof fetch; timeoutMs?: number }

/** Calls the proxy. Every request can be cancelled and times out, even while its body is still loading. */
export function createRequest(options: ServiceOptions = {}) {
  const timeoutMs = options.timeoutMs ?? 15_000

  return async function request(parameters: Record<string, string>, signal: AbortSignal): Promise<unknown> {
    if (signal.aborted) throw new RequestCancelled()
    const url = `/api/openweather?${new URLSearchParams(parameters)}`
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancel: () => void = () => {}
    const interrupted = new Promise<never>((_, reject) => {
      cancel = () => {
        controller.abort()
        reject(new RequestCancelled())
      }
      signal.addEventListener('abort', cancel, { once: true })
      timer = setTimeout(() => {
        controller.abort()
        reject(new WeatherError('The weather request timed out. Please try again.'))
      }, timeoutMs)
    })
    try {
      const work = (async () => {
        const response = await (options.fetcher ?? fetch)(url, { signal: controller.signal })
        if (!response.ok) throw responseError(response.status)
        try { return await response.json() as unknown } catch { throw invalidResponse() }
      })()
      return await Promise.race([work, interrupted])
    } catch (error) {
      if (error instanceof WeatherError || error instanceof RequestCancelled) throw error
      throw new WeatherError('Unable to connect to OpenWeather. Check your connection and try again.')
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
  }
}

export function createWeatherService(options: ServiceOptions = {}): WeatherService {
  const request = createRequest(options)

  return {
    async findLocations(query, signal) {
      const find = (city: string) => request({ q: query.countryCode ? `${city},${query.countryCode}` : city }, signal)
      let data = await find(query.city)
      // OpenWeather knows some cities only with the suffix for "city", such as Sapporo.
      if (Array.isArray(data) && !data.length && /^\p{Script=Han}+(?<!市)$/u.test(query.city)) data = await find(`${query.city}市`)
      if (signal.aborted) throw new RequestCancelled()
      return parseLocations(data, query.countryCode)
    },
    async getWeather(location, signal) {
      if (!validLocation(location)) throw invalidResponse()
      const data = await request({ lat: String(location.latitude), lon: String(location.longitude) }, signal)
      if (signal.aborted) throw new RequestCancelled()
      return parseWeather(data, location)
    },
  }
}

export const weatherService = createWeatherService()
