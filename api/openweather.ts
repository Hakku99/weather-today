// Vercel Function: keeps the OpenWeather key on the server and exposes only the lookups the app needs.
//   ?q=Tokyo,JP        -> geocoding
//   ?lat=35.6&lon=139  -> current weather, with the 5-day forecast under `forecast` (null if it fails)
//   ?place&lat=35.6&lon=139  -> name of the nearest place
//   ?place             -> the same, for the approximate location Vercel derives from the visitor's IP address
const CACHE_SECONDS = { geocoding: 86_400, weather: 300 }

function coordinate(value: string | null, limit: number): string | null {
  if (!value?.trim()) return null
  const number = Number(value)
  return Number.isFinite(number) && Math.abs(number) <= limit ? String(number) : null
}

type Target = { path: string; parameters: Record<string, string>; cache: number; extra?: string }
const PRIVATE = 0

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
  return { path: '/data/2.5/weather', extra: '/data/2.5/forecast', parameters: { lat, lon, units: 'metric', lang: 'en' }, cache: CACHE_SECONDS.weather }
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

  const load = (path: string) => {
    const url = new URL(path, 'https://api.openweathermap.org')
    url.search = new URLSearchParams({ ...target.parameters, appid: apiKey }).toString()
    return fetch(url, { signal: AbortSignal.timeout(10_000) })
  }
  // The forecast is a bonus: losing it must not hide the current weather.
  const loadExtra = async (path: string): Promise<unknown> => {
    try {
      const response = await load(path)
      if (response.ok) return await response.json()
      console.error(`OpenWeather forecast responded with ${response.status}.`)
    } catch { console.error('OpenWeather forecast request failed.') }
    return null
  }
  try {
    const [response, forecast] = await Promise.all([load(target.path), target.extra ? loadExtra(target.extra) : undefined])
    if (!response.ok) {
      console.error(`OpenWeather responded with ${response.status}.`)
      // Only statuses the visitor can act on pass through; a rejected key is our fault, not theirs.
      return failure([400, 404, 429].includes(response.status) ? response.status : 502, 'Weather provider error.')
    }
    const data = await response.json()
    // A partial answer must not be cached for long.
    const cache = forecast === null ? Math.min(target.cache, 30) : target.cache
    return Response.json(target.extra ? { ...data, forecast } : data, {
      headers: { 'Cache-Control': cache === PRIVATE ? 'no-store' : `public, max-age=0, s-maxage=${cache}` },
    })
  } catch {
    // Never log the error itself: it can carry the request URL, which contains the key.
    console.error('OpenWeather request failed.')
    return failure(502, 'Weather provider unavailable.')
  }
}
