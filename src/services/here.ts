import { parseLocations } from '../helpers/weatherData'
import type { Location } from '../types/weather'
import { RequestCancelled, WeatherError } from './errors'
import { createRequest } from './weather'

const request = createRequest()
const notFound = () => new WeatherError('Your location could not be found. Search for a city instead.')
/** About one kilometre: enough to name a city without sending an exact position. */
const blur = (degrees: number) => degrees.toFixed(2)

/** Resolves to null when the device cannot tell where it is. Rejects when the visitor said no. */
function devicePosition(signal: AbortSignal): Promise<GeolocationCoordinates | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new RequestCancelled())
    // The permission prompt has no time limit, so Reset must be able to end the wait.
    signal.addEventListener('abort', () => reject(new RequestCancelled()), { once: true })
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(coords),
      (error) => error.code === error.PERMISSION_DENIED
        ? reject(new WeatherError('Location access is blocked. Allow it in your browser, or search for a city.'))
        : resolve(null),
      { timeout: 8_000, maximumAge: 600_000 },
    )
  })
}

/** The city the visitor is in: from the device if possible, otherwise roughly from the IP address. */
export async function findHere(signal: AbortSignal): Promise<Location> {
  const position = await devicePosition(signal)
  const place = (parameters: Record<string, string>) => request({ place: '', ...parameters }, signal)
  const data = await (position
    ? place({ lat: blur(position.latitude), lon: blur(position.longitude) })
    // Only Vercel knows the address's location. Locally, or behind some networks, there is none.
    : place({}).catch((error: unknown) => { throw error instanceof RequestCancelled ? error : notFound() }))
  // The middle of an ocean has no city.
  if (Array.isArray(data) && !data.length) throw notFound()
  return parseLocations(data)[0] ?? Promise.reject(notFound())
}
