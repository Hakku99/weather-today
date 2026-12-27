import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../../api/openweather'

const call = (query: string, headers: Record<string, string> = {}) => GET(new Request(`http://localhost/api/openweather?${query}`, { headers }))
const fetcher = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubEnv('OPENWEATHER_API_KEY', 'server-secret')
  vi.stubGlobal('fetch', fetcher.mockReset())
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('OpenWeather proxy', () => {
  it('adds the key upstream and returns cacheable geocoding data', async () => {
    fetcher.mockResolvedValue(Response.json([{ name: 'Tokyo' }]))
    const response = await call('q=Tokyo%2CJP&appid=attacker&limit=50')
    const url = new URL(String(fetcher.mock.calls[0]?.[0]))
    expect(url.origin + url.pathname).toBe('https://api.openweathermap.org/geo/1.0/direct')
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'Tokyo,JP', limit: '5', appid: 'server-secret' })
    expect(response.headers.get('cache-control')).toContain('s-maxage=86400')
    expect(await response.json()).toEqual([{ name: 'Tokyo' }])
  })
  it('combines metric weather with the Open-Meteo forecast, which never sees the key', async () => {
    fetcher.mockImplementation(async url => Response.json(String(url).includes('open-meteo') ? { hourly: {} } : { main: { temp: 1 } }))
    const response = await call('lat=0&lon=-103.7')
    const urls = fetcher.mock.calls.map(([url]) => new URL(String(url)))
    expect(urls.map(url => url.origin + url.pathname)).toEqual(['https://api.openweathermap.org/data/2.5/weather', 'https://api.open-meteo.com/v1/forecast'])
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({ lat: '0', lon: '-103.7', units: 'metric', lang: 'en', appid: 'server-secret' })
    expect(Object.fromEntries(urls[1]!.searchParams)).toMatchObject({
      latitude: '0', longitude: '-103.7', models: 'icon_seamless', timezone: 'auto', timeformat: 'unixtime', wind_speed_unit: 'ms',
    })
    expect(String(urls[1])).not.toContain('server-secret')
    expect(await response.json()).toEqual({ main: { temp: 1 }, forecast: { hourly: {} } })
    expect(response.headers.get('cache-control')).toContain('s-maxage=300')
  })
  it.each(['status', 'network', 'body'])('keeps current weather when the forecast fails (%s), cached only briefly', async (kind) => {
    fetcher.mockImplementation(async url => {
      if (!String(url).includes('open-meteo')) return Response.json({ main: { temp: 1 } })
      if (kind === 'network') throw new Error('https://x/?appid=server-secret')
      return new Response(kind === 'body' ? '{broken' : 'server-secret', { status: kind === 'status' ? 500 : 200 })
    })
    const response = await call('lat=0&lon=0')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('s-maxage=30')
    expect(await response.json()).toEqual({ main: { temp: 1 }, forecast: null })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('server-secret')
  })
  it('names the place at given coordinates', async () => {
    fetcher.mockResolvedValue(Response.json([{ name: 'Tokyo' }]))
    const response = await call('place&lat=35.6&lon=139.7', { 'x-vercel-ip-latitude': '1', 'x-vercel-ip-longitude': '2' })
    const url = new URL(String(fetcher.mock.calls[0]?.[0]))
    expect(url.pathname).toBe('/geo/1.0/reverse')
    expect(Object.fromEntries(url.searchParams)).toEqual({ lat: '35.6', lon: '139.7', limit: '1', appid: 'server-secret' })
    expect(response.headers.get('cache-control')).toContain('s-maxage=86400')
  })
  it('uses the approximate address location only when asked, and never caches it', async () => {
    fetcher.mockResolvedValue(Response.json([{ name: 'Johor Bahru' }]))
    const response = await call('place', { 'x-vercel-ip-latitude': '1.49', 'x-vercel-ip-longitude': '103.74' })
    expect(new URL(String(fetcher.mock.calls[0]?.[0])).searchParams.get('lat')).toBe('1.49')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
  it.each(['', 'q=', 'place', 'place&lat=1', 'place&lat=91&lon=0', 'lat=1', 'lat=&lon=', 'lat=91&lon=0', 'lat=0&lon=181', 'lat=x&lon=0', `q=${'a'.repeat(201)}`])('rejects "%s" without calling the provider', async (query) => {
    expect((await call(query)).status).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('fails closed without a key', async () => {
    vi.stubEnv('OPENWEATHER_API_KEY', '')
    expect((await call('q=Tokyo')).status).toBe(500)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it.each([[401, 502], [403, 502], [500, 502], [404, 404], [429, 429]])('maps provider HTTP %s to %s, uncached and without provider details', async (upstream, expected) => {
    fetcher.mockResolvedValue(new Response('server-secret', { status: upstream }))
    const response = await call('q=Tokyo')
    expect(response.status).toBe(expected)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.text()).not.toContain('server-secret')
  })
  it('hides network errors and malformed provider data', async () => {
    fetcher.mockRejectedValueOnce(new Error('https://x/?appid=server-secret')).mockResolvedValueOnce(new Response('{broken'))
    for (let i = 0; i < 2; i++) {
      const response = await call('q=Tokyo')
      expect(response.status).toBe(502)
      expect(await response.text()).not.toContain('server-secret')
    }
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('server-secret')
  })
})
