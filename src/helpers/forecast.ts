import type { Day, Sky, Weather } from '../types/weather'
import { finite, record, text } from './json'

const SKIES: Record<string, Sky> = {
  Clear: 'clear', Clouds: 'clouds', Rain: 'rain', Drizzle: 'rain', Thunderstorm: 'thunder', Snow: 'snow',
}
/** Haze, dust, smoke and the other rare categories all look like mist from a window. */
export const skyOf = (category: string): Sky => SKIES[category] ?? 'mist'

const DAY_COUNT = 5
// When two categories are equally common, show the one people need to prepare for.
const SEVERITY: Sky[] = ['clear', 'clouds', 'mist', 'rain', 'snow', 'thunder']

type Slice = { time: number; category: string } & Pick<Day, 'temperature' | 'feelsLike' | 'minimum' | 'maximum' | 'humidity' | 'wind' | 'rainChance'>
type Current = Pick<Weather, 'temperature' | 'category' | 'humidity' | 'minimum' | 'maximum' | 'observedAt' | 'utcOffset'>

const number = (value: unknown) => finite(value) ? value : null
const percent = (value: unknown) => finite(value) && value >= 0 && value <= 100 ? value : null
const localDate = (time: number, offset: number) => new Date((time + offset) * 1000).toISOString().slice(0, 10)
const localHour = (time: number, offset: number) => new Date((time + offset) * 1000).getUTCHours()
const extreme = (pick: (...values: number[]) => number, values: (number | null)[]) => {
  const known = values.filter(finite)
  return known.length ? pick(...known) : null
}

function parseSlice(value: unknown): Slice | null {
  const data = record(value)
  const main = record(data.main)
  const category = text(record(Array.isArray(data.weather) ? data.weather[0] : null).main)
  if (!finite(data.dt) || !Number.isFinite(new Date(data.dt * 1000).getTime()) || !finite(main.temp) || !category) return null
  const chance = finite(data.pop) ? percent(Math.round(data.pop * 100)) : null
  return {
    time: data.dt, category, temperature: main.temp, feelsLike: number(main.feels_like),
    minimum: number(main.temp_min), maximum: number(main.temp_max), humidity: percent(main.humidity),
    wind: number(record(data.wind).speed), rainChance: chance,
  }
}

function mostCommon(slices: Slice[]): string {
  const counts = new Map<string, number>()
  for (const { category } of slices) counts.set(category, (counts.get(category) ?? 0) + 1)
  const rank = (category: string) => (counts.get(category) ?? 0) * 10 + SEVERITY.indexOf(skyOf(category))
  return [...counts.keys()].reduce((best, category) => rank(category) > rank(best) ? category : best)
}

/** Turns OpenWeather's 3-hour steps into local calendar days. Today keeps the observed values. */
export function parseDays(payload: Record<string, unknown>, current: Current): [Day, ...Day[]] {
  const list = record(payload.forecast).list
  const slices = (Array.isArray(list) ? list : []).map(parseSlice).filter(slice => slice !== null)
  const offset = current.utcOffset ?? 0
  const now = current.observedAt ?? slices[0]?.time ?? 0
  const today = localDate(now, offset)
  const byDate = new Map<string, Slice[]>()
  for (const slice of slices) {
    const date = localDate(slice.time, offset)
    if (date >= today) byDate.set(date, [...(byDate.get(date) ?? []), slice])
  }
  const rest = byDate.get(today) ?? []
  byDate.delete(today)
  const first: Day = {
    date: today, sky: skyOf(current.category), category: current.category, temperature: current.temperature,
    feelsLike: number(record(payload.main).feels_like), wind: number(record(payload.wind).speed), humidity: current.humidity,
    minimum: current.minimum === null ? null : extreme(Math.min, [current.minimum, ...rest.map(slice => slice.minimum)]),
    maximum: current.maximum === null ? null : extreme(Math.max, [current.maximum, ...rest.map(slice => slice.maximum)]),
    // After the last step of the day, the next step is the best estimate left.
    rainChance: extreme(Math.max, (rest.length ? rest : slices.slice(0, 1)).map(slice => slice.rainChance)),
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
      minimum: extreme(Math.min, steps.map(slice => slice.minimum)),
      maximum: extreme(Math.max, steps.map(slice => slice.maximum)),
      rainChance: extreme(Math.max, steps.map(slice => slice.rainChance)),
    }
  })
  return [first, ...later]
}
