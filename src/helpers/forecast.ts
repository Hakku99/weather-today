import type { Day, Hour, Sky, Weather } from '../types/weather'
import { finite, record } from './json'

const SKIES: Record<string, Sky> = {
  Clear: 'clear', Clouds: 'clouds', Rain: 'rain', Drizzle: 'rain', Thunderstorm: 'thunder', Snow: 'snow',
}
/** Haze, dust, smoke and the other rare categories all look like mist from a window. */
export const skyOf = (category: string): Sky => SKIES[category] ?? 'mist'

/** Names Open-Meteo's WMO weather codes like OpenWeather's categories. */
function categoryOf(code: unknown): string | null {
  if (!finite(code) || code < 0 || code > 99) return null
  if (code <= 1) return 'Clear'
  if (code <= 3) return 'Clouds'
  if (code === 45 || code === 48) return 'Fog'
  if (code >= 51 && code <= 57) return 'Drizzle'
  if (code >= 61 && code <= 67 || code >= 80 && code <= 82) return 'Rain'
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return 'Snow'
  return code >= 95 ? 'Thunderstorm' : null
}

const DAY_COUNT = 5
const HOUR = 3_600
// When two categories are equally common, show the one people need to prepare for.
const SEVERITY: Sky[] = ['clear', 'clouds', 'mist', 'rain', 'snow', 'thunder']

type Slice = Hour & Pick<Day, 'feelsLike' | 'humidity' | 'wind'>
type Current = Pick<Weather, 'temperature' | 'category' | 'humidity' | 'minimum' | 'maximum' | 'observedAt' | 'utcOffset'>

const number = (value: unknown) => finite(value) ? value : null
const percent = (value: unknown) => finite(value) && value >= 0 && value <= 100 ? value : null
const localDate = (time: number, offset: number) => new Date((time + offset) * 1000).toISOString().slice(0, 10)
const localHour = (time: number, offset: number) => new Date((time + offset) * 1000).getUTCHours()
const extreme = (pick: (...values: number[]) => number, values: (number | null)[]) => {
  const known = values.filter(finite)
  return known.length ? pick(...known) : null
}

/** Open-Meteo sends one array per field, all in the order of `time`. */
function parseSlices(forecast: unknown): Slice[] {
  const hourly = record(record(forecast).hourly)
  const column = (name: string): unknown[] => Array.isArray(hourly[name]) ? hourly[name] : []
  const [codes, temperatures, feelsLike, humidity, wind, chances] = ['weather_code', 'temperature_2m', 'apparent_temperature',
    'relative_humidity_2m', 'wind_speed_10m', 'precipitation_probability'].map(column) as [unknown[], unknown[], unknown[], unknown[], unknown[], unknown[]]
  return column('time').flatMap((time, i) => {
    const category = categoryOf(codes[i])
    const temperature = temperatures[i]
    if (!finite(time) || !Number.isFinite(new Date(time * 1000).getTime()) || !finite(temperature) || !category) return []
    return [{
      time, category, sky: skyOf(category), temperature, feelsLike: number(feelsLike[i]),
      humidity: percent(humidity[i]), wind: number(wind[i]), rainChance: percent(chances[i]),
    }]
  })
}
const hoursOf = (slices: Slice[]) => slices.map(({ time, sky, category, temperature, rainChance }): Hour => ({ time, sky, category, temperature, rainChance }))

function mostCommon(slices: Slice[]): string {
  const counts = new Map<string, number>()
  for (const { category } of slices) counts.set(category, (counts.get(category) ?? 0) + 1)
  const rank = (category: string) => (counts.get(category) ?? 0) * 10 + SEVERITY.indexOf(skyOf(category))
  return [...counts.keys()].reduce((best, category) => rank(category) > rank(best) ? category : best)
}

/** Turns Open-Meteo's hours into local calendar days. Today keeps the observed values. */
export function parseDays(payload: Record<string, unknown>, current: Current): [Day, ...Day[]] {
  const slices = parseSlices(payload.forecast)
  const offset = current.utcOffset ?? 0
  const now = current.observedAt ?? slices[0]?.time ?? 0
  const today = localDate(now, offset)
  // The forecast starts at midnight; what is left of today starts with the current hour.
  const upcoming = slices.filter(slice => slice.time > now - HOUR)
  const byDate = new Map<string, Slice[]>()
  for (const slice of upcoming) {
    const date = localDate(slice.time, offset)
    if (date >= today) byDate.set(date, [...(byDate.get(date) ?? []), slice])
  }
  // Around midnight the observation can be older than the whole forecast; the next hour is then the best estimate.
  const rest = byDate.get(today) ?? upcoming.slice(0, 1)
  byDate.delete(today)
  const first: Day = {
    date: today, sky: skyOf(current.category), category: current.category, temperature: current.temperature,
    feelsLike: number(record(payload.main).feels_like), wind: number(record(payload.wind).speed), humidity: current.humidity,
    minimum: current.minimum === null ? null : extreme(Math.min, [current.minimum, ...rest.map(slice => slice.temperature)]),
    maximum: current.maximum === null ? null : extreme(Math.max, [current.maximum, ...rest.map(slice => slice.temperature)]),
    rainChance: extreme(Math.max, rest.map(slice => slice.rainChance)),
    hours: hoursOf(rest),
  }
  const later = [...byDate].sort(([a], [b]) => a < b ? -1 : 1).slice(0, DAY_COUNT - 1).map(([date, steps]): Day => {
    const daytime = steps.filter(({ time }) => { const hour = localHour(time, offset); return hour >= 6 && hour < 21 })
    const relevant = daytime.length ? daytime : steps
    const category = mostCommon(relevant)
    const distance = ({ time }: Slice) => Math.abs(localHour(time, offset) - 13)
    const midday = relevant.reduce((best, slice) => distance(slice) < distance(best) ? slice : best)
    return {
      date, sky: skyOf(category), category, temperature: midday.temperature, feelsLike: midday.feelsLike,
      humidity: midday.humidity, wind: midday.wind,
      minimum: extreme(Math.min, steps.map(slice => slice.temperature)),
      maximum: extreme(Math.max, steps.map(slice => slice.temperature)),
      rainChance: extreme(Math.max, steps.map(slice => slice.rainChance)),
      hours: hoursOf(steps),
    }
  })
  return [first, ...later]
}
