import { describe, expect, it } from 'vitest'
import { fullForecast, fullWeather, johor } from '../test/weatherFixtures'
import { skyOf } from './forecast'
import { parseWeather } from './weatherData'

const daysOf = (payload: Record<string, unknown>) => parseWeather({ ...fullWeather(), ...payload }, johor).days
const step = (time: string, category: string, rest: { temp?: number; pop?: number } = {}) => ({
  dt: Date.parse(time) / 1000, pop: rest.pop ?? 0, weather: [{ main: category }],
  main: { temp: rest.temp ?? 25, temp_min: rest.temp ?? 25, temp_max: rest.temp ?? 25 },
})

describe('forecast days', () => {
  it('groups 3-hour steps by the local date and caps them at five days', () => {
    const days = daysOf({})
    expect(days.map(day => [day.date, day.sky])).toEqual([
      ['2026-10-03', 'clouds'], ['2026-10-04', 'rain'], ['2026-10-05', 'thunder'], ['2026-10-06', 'clear'], ['2026-10-07', 'mist'],
    ])
    // Today keeps the observed temperature but widens its range with the hours still to come.
    expect(days[0]).toMatchObject({ temperature: 28.6, feelsLike: 32.4, minimum: 25, maximum: 30.1, wind: 4.1, rainChance: 0 })
    expect(days[2]).toMatchObject({ temperature: 25, minimum: 23, maximum: 27, rainChance: 40, wind: 5 })
  })
  it('uses the location offset, not UTC, to split days', () => {
    // 17:00 UTC is already the next day in Johor Bahru.
    expect(daysOf({ forecast: { list: [step('2026-10-03T17:00:00Z', 'Rain')] } }).map(day => day.date)).toEqual(['2026-10-03', '2026-10-04'])
    expect(daysOf({ timezone: 0, forecast: { list: [step('2026-10-03T17:00:00Z', 'Rain')] } })).toHaveLength(1)
  })
  it('describes the daytime, prefers the more severe weather on a tie, and keeps the full range', () => {
    const [, day] = daysOf({ forecast: { list: [
      step('2026-10-03T17:00:00Z', 'Snow', { temp: 10 }), step('2026-10-03T20:00:00Z', 'Snow', { temp: 11 }), // 01:00 and 04:00
      step('2026-10-04T02:00:00Z', 'Clear', { temp: 24 }), step('2026-10-04T05:00:00Z', 'Rain', { temp: 30, pop: .55 }), // 10:00 and 13:00
    ] } })
    expect(day).toMatchObject({ sky: 'rain', temperature: 30, minimum: 10, maximum: 30, rainChance: 55 })
  })
  it.each([null, undefined, 'x', {}, { list: 'x' }, { list: [null, {}, { dt: 'x' }, { dt: 1e20, main: { temp: 1 }, weather: [{ main: 'Rain' }] }] }])('survives a bad forecast %j', (forecast) => {
    expect(daysOf({ forecast })).toHaveLength(1)
  })
  it('skips broken steps without losing the good ones', () => {
    const { list } = fullForecast()
    expect(daysOf({ forecast: { list: [{ dt: 1 }, ...list] } })).toHaveLength(5)
  })
  it.each([['Drizzle', 'rain'], ['Thunderstorm', 'thunder'], ['Fog', 'mist'], ['Tornado', 'mist'], ['Something new', 'mist']] as const)('draws %s as %s', (category, sky) => {
    expect(skyOf(category)).toBe(sky)
  })
})
