import { describe, expect, it } from 'vitest'
import { fullWeather, johor } from '../test/weatherFixtures'
import { skyOf } from './forecast'
import { parseWeather } from './weatherData'

const daysOf = (payload: Record<string, unknown>) => parseWeather({ ...fullWeather(), ...payload }, johor).days
type Step = [time: string, code: unknown, temperature?: unknown, rainChance?: unknown]
const forecast = (...steps: Step[]) => ({ hourly: {
  time: steps.map(([time]) => Date.parse(time) / 1000), weather_code: steps.map(([, code]) => code),
  temperature_2m: steps.map(([, , temperature = 25]) => temperature), precipitation_probability: steps.map(([, , , chance = 0]) => chance),
} })
const clock = (time: number, offset = 28_800) => new Date((time + offset) * 1000).toISOString().slice(0, 16)

describe('forecast days', () => {
  it('groups hours by the local date', () => {
    const days = daysOf({})
    expect(days.map(day => [day.date, day.sky])).toEqual([
      ['2026-10-03', 'clouds'], ['2026-10-04', 'rain'], ['2026-10-05', 'thunder'], ['2026-10-06', 'clear'], ['2026-10-07', 'mist'],
    ])
    // Today keeps the observed temperature but widens its range with the hours still to come.
    expect(days[0]).toMatchObject({ temperature: 28.6, feelsLike: 32.4, minimum: 25, maximum: 30.1, wind: 4.1, rainChance: 0 })
    expect(days[2]).toMatchObject({ temperature: 25, minimum: 23, maximum: 27, rainChance: 40, wind: 5 })
  })
  it('gives today the hours that are left, and every other day all of them', () => {
    const days = daysOf({ dt: fullWeather().dt + 40 * 60 }) // 12:40
    expect(days.map(day => day.hours.length)).toEqual([12, 24, 24, 24, 24])
    expect([days[0].hours[0]!, days[0].hours[11]!].map(hour => [clock(hour.time), hour.sky])).toEqual([['2026-10-03T12:00', 'clouds'], ['2026-10-03T23:00', 'clouds']])
    expect([days[1]!.hours[0]!, days[1]!.hours[23]!].map(hour => clock(hour.time))).toEqual(['2026-10-04T00:00', '2026-10-04T23:00'])
    expect(days[2]!.hours[15]).toEqual({ time: expect.any(Number), sky: 'thunder', category: 'Thunderstorm', temperature: 27, rainChance: 40 })
  })
  it('uses the location offset, not UTC, to split days', () => {
    // 17:00 UTC is already the next day in Johor Bahru.
    const evening = forecast(['2026-10-03T17:00:00Z', 61])
    expect(daysOf({ forecast: evening }).map(day => day.date)).toEqual(['2026-10-03', '2026-10-04'])
    expect(daysOf({ timezone: 0, forecast: evening })).toHaveLength(1)
    // India is half an hour off, and so are its hours: 18:30 UTC is midnight.
    expect(daysOf({ timezone: 19_800, forecast: forecast(['2026-10-03T17:30:00Z', 0], ['2026-10-03T18:30:00Z', 0]) })[1]!.hours.map(hour => clock(hour.time, 19_800))).toEqual(['2026-10-04T00:00'])
  })
  it('describes the daytime, prefers the more severe weather on a tie, and keeps the full range', () => {
    const [, day] = daysOf({ forecast: forecast(
      ['2026-10-03T17:00:00Z', 71, 10], ['2026-10-03T20:00:00Z', 71, 11], // 01:00 and 04:00
      ['2026-10-04T02:00:00Z', 0, 24], ['2026-10-04T05:00:00Z', 61, 30, 55], // 10:00 and 13:00
    ) })
    expect(day).toMatchObject({ sky: 'rain', temperature: 30, minimum: 10, maximum: 30, rainChance: 55 })
  })
  it.each([null, undefined, 'x', {}, { hourly: 'x' }, { hourly: { time: 'x' } }, { hourly: { time: [1_791_003_600] } },
    { hourly: { time: [null, 'x', 1e20], temperature_2m: [1, 1, 1], weather_code: [61, 61, 61] } }])('survives a bad forecast %j', (bad) => {
    const days = daysOf({ forecast: bad })
    expect(days).toHaveLength(1)
    expect(days[0].hours).toEqual([])
  })
  it('skips broken hours without losing the good ones, and keeps a missing rain chance missing', () => {
    const [today] = daysOf({ forecast: forecast(['2026-10-03T05:00:00Z', 61, null], ['2026-10-03T06:00:00Z', 200], ['2026-10-03T07:00:00Z', 61, 31, null]) })
    expect(today.hours).toEqual([{ time: Date.parse('2026-10-03T07:00:00Z') / 1000, sky: 'rain', category: 'Rain', temperature: 31, rainChance: null }])
  })
  it.each([[0, 'Clear'], [1, 'Clear'], [2, 'Clouds'], [3, 'Clouds'], [45, 'Fog'], [48, 'Fog'], [51, 'Drizzle'], [57, 'Drizzle'], [61, 'Rain'], [67, 'Rain'],
    [71, 'Snow'], [77, 'Snow'], [80, 'Rain'], [82, 'Rain'], [85, 'Snow'], [86, 'Snow'], [95, 'Thunderstorm'], [99, 'Thunderstorm']])('reads weather code %s as %s', (code, category) => {
    expect(daysOf({ forecast: forecast(['2026-10-03T05:00:00Z', code]) })[0].hours[0]?.category).toBe(category)
  })
  it.each([['Drizzle', 'rain'], ['Thunderstorm', 'thunder'], ['Fog', 'mist'], ['Tornado', 'mist'], ['Something new', 'mist']] as const)('draws %s as %s', (category, sky) => {
    expect(skyOf(category)).toBe(sky)
  })
})
