import { afterEach, describe, expect, it, vi } from 'vitest'
import { createWeatherService } from './weather'
import { RequestCancelled } from './errors'
import { deferred, fullWeather, johor, locationPayload } from '../test/weatherFixtures'

afterEach(() => vi.useRealTimers())
const signal = () => new AbortController().signal
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })

describe('OpenWeather requests', () => {
  it('encodes city/country and fetches coordinate-based weather', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json([locationPayload(johor)])).mockResolvedValueOnce(json(fullWeather()))
    const service = createWeatherService({ fetcher })
    await expect(service.findLocations({ city: 'Kuala Lumpur', countryCode: 'MY' }, signal())).resolves.toEqual([johor])
    await service.getWeather(johor, signal())
    const geo = new URL(String(fetcher.mock.calls[0]?.[0]), 'http://localhost')
    expect(geo.pathname).toBe('/api/openweather')
    expect(geo.searchParams.get('q')).toBe('Kuala Lumpur,MY')
    const weather = new URL(String(fetcher.mock.calls[1]?.[0]), 'http://localhost')
    expect(weather.searchParams.get('lat')).toBe('1.4927')
    expect(weather.searchParams.get('lon')).toBe('103.7414')
    expect(weather.searchParams.has('q')).toBe(false)
  })
  it('rejects invalid locations before fetching', async () => {
    const fetcher = vi.fn<typeof fetch>()
    const service = createWeatherService({ fetcher })
    await expect(service.getWeather({ ...johor, longitude: 181 }, signal())).rejects.toThrow('invalid data')
    expect(fetcher).not.toHaveBeenCalled()
  })
  it.each([[404, 'No weather'], [429, 'limit reached'], [500, 'temporarily unavailable'], [502, 'temporarily unavailable'], [400, 'could not process']])('handles HTTP %s with sanitized guidance', async (status, message) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json({ message: '<secret provider detail>' }, Number(status)))
    const service = createWeatherService({ fetcher })
    await expect(service.findLocations({ city: 'Johor' }, signal())).rejects.toThrow(String(message))
  })
  it('handles offline and malformed JSON without exposing request details', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('secret URL')).mockResolvedValueOnce(new Response('{broken'))
    const service = createWeatherService({ fetcher })
    await expect(service.findLocations({ city: 'Johor' }, signal())).rejects.toThrow('Check your connection')
    await expect(service.findLocations({ city: 'Johor' }, signal())).rejects.toThrow('invalid data')
  })
  it('times out through stalled body processing and aborts the transport', async () => {
    vi.useFakeTimers()
    const body = deferred<unknown>()
    const response = { ok: true, json: () => body.promise } as Response
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response)
    const promise = createWeatherService({ fetcher, timeoutMs: 50 }).findLocations({ city: 'Johor' }, signal())
    const assertion = expect(promise).rejects.toThrow('timed out')
    await vi.advanceTimersByTimeAsync(50)
    await assertion
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    body.resolve([])
  })
  it('cancels before headers and after headers even if the transport ignores abort', async () => {
    for (const afterHeaders of [false, true]) {
      const waiting = deferred<unknown>()
      const response = { ok: true, json: () => waiting.promise } as Response
      const fetcher = vi.fn<typeof fetch>()
      if (afterHeaders) fetcher.mockResolvedValue(response)
      else fetcher.mockImplementation(async () => { await waiting.promise; return json([]) })
      const controller = new AbortController()
      const request = createWeatherService({ fetcher }).findLocations({ city: 'Johor' }, controller.signal)
      const assertion = expect(request).rejects.toBeInstanceOf(RequestCancelled)
      await Promise.resolve()
      controller.abort()
      await assertion
      waiting.resolve([])
    }
  })
  it('retries a Chinese name with the suffix OpenWeather may need', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json([]))
      .mockResolvedValueOnce(json([{ name: 'Sapporo', country: 'JP', lat: 43, lon: 141, local_names: { zh: '札幌市;札幌' } }]))
    const service = createWeatherService({ fetcher })
    await expect(service.findLocations({ city: '札幌', countryCode: 'JP' }, signal())).resolves.toMatchObject([{ city: 'Sapporo', cityZh: '札幌市' }])
    expect(fetcher.mock.calls.map(([url]) => new URL(String(url), 'http://localhost').searchParams.get('q'))).toEqual(['札幌,JP', '札幌市,JP'])
  })
  it.each(['Nowhere', '札幌市'])('does not retry %s', async (city) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json([]))
    await expect(createWeatherService({ fetcher }).findLocations({ city }, signal())).rejects.toThrow('No matching location')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
