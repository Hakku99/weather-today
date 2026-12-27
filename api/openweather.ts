// Vercel Function: keeps the OpenWeather key on the server and exposes only the lookups the app needs.
//   ?q=Tokyo,JP        -> geocoding
//   ?lat=35.6&lon=139  -> current weather, with Open-Meteo's hourly 5-day forecast under `forecast` (null if it fails)
//   ?place&lat=35.6&lon=139  -> name of the nearest place
//   ?place             -> the same, for the approximate location Vercel derives from the visitor's IP address
const CACHE_SECONDS = { geocoding: 86_400, weather: 300 }

function coordinate(value: string | null, limit: number): string | null {
  if (!value?.trim()) return null
  const number = Number(value)
  return Number.isFinite(number) && Math.abs(number) <= limit ? String(number) : null
}

type Target = { path: string; parameters: Record<string, string>; cache: number; forecast?: URL }
const PRIVATE = 0

/** ICON was the closest to the airport readings around Johor Bahru and Singapore; the default model ran colder. */
function forecastUrl(latitude: string, longitude: string): URL {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude, longitude, models: 'icon_seamless', forecast_days: '5', timezone: 'auto', timeformat: 'unixtime', wind_speed_unit: 'ms',
    hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m',
  }).toString()
  return url
}

function resolveTarget(query: URLSearchParams, headers: Headers): Target | null {
  if (query.has('place')) {
    const byAddress = !query.has('lat') && !query.has('lon')
    const lat = coordinate(byAddress ? headers.get('x-vercel-ip-latitude') : query.get('lat'), 90)
    const lon = coordinate(byAddress ? headers.get('x-vercel-ip-longitude') : query.get('lon'), 180)
    if (lat === null || lon === null) return null
    // An answer based on the visitor's address must never be shared through the CDN.
    return { path: '/geo/1.0/reverse', parameters: { lat, lon, limit: '1' }, cache: byAddress ? PRIVATE : CACHE_SECONDS.geocoding }
  }
  const q = query.get('q')?.trim()
  if (q) return q.length <= 200 ? { path: '/geo/1.0/direct', parameters: { q, limit: '5' }, cache: CACHE_SECONDS.geocoding } : null
  const lat = coordinate(query.get('lat'), 90)
  const lon = coordinate(query.get('lon'), 180)
  if (lat === null || lon === null) return null
  return { path: '/data/2.5/weather', forecast: forecastUrl(lat, lon), parameters: { lat, lon, units: 'metric', lang: 'en' }, cache: CACHE_SECONDS.weather }
}

const failure = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(request: Request): Promise<Response> {
  const target = resolveTarget(new URL(request.url).searchParams, request.headers)
  if (!target) return failure(400, 'Provide q, or valid lat and lon.')

  const apiKey = process.env.OPENWEATHER_API_KEY?.trim()
  if (!apiKey) {
    console.error('OPENWEATHER_API_KEY is not set.')
    return failure(500, 'Weather service is not configured.')
  }

  const load = (url: URL) => fetch(url, { signal: AbortSignal.timeout(10_000) })
  const main = new URL(target.path, 'https://api.openweathermap.org')
  main.search = new URLSearchParams({ ...target.parameters, appid: apiKey }).toString()
  // The forecast is a bonus: losing it must not hide the current weather.
  const loadForecast = async (url: URL): Promise<unknown> => {
    try {
      const response = await load(url)
      if (response.ok) return await response.json()
      console.error(`Open-Meteo responded with ${response.status}.`)
    } catch { console.error('Open-Meteo request failed.') }
    return null
  }
  try {
    const [response, forecast] = await Promise.all([load(main), target.forecast ? loadForecast(target.forecast) : undefined])
    if (!response.ok) {
      console.error(`OpenWeather responded with ${response.status}.`)
      // Only statuses the visitor can act on pass through; a rejected key is our fault, not theirs.
      return failure([400, 404, 429].includes(response.status) ? response.status : 502, 'Weather provider error.')
    }
    const data = await response.json()
    // A partial answer must not be cached for long.
    const cache = forecast === null ? Math.min(target.cache, 30) : target.cache
    return Response.json(target.forecast ? { ...data, forecast } : data, {
      headers: { 'Cache-Control': cache === PRIVATE ? 'no-store' : `public, max-age=0, s-maxage=${cache}` },
    })
  } catch {
    // Never log the error itself: it can carry the request URL, which contains the key.
    console.error('OpenWeather request failed.')
    return failure(502, 'Weather provider unavailable.')
  }
}
