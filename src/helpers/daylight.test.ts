import { describe, expect, it } from 'vitest'
import { fullWeather, johor } from '../test/weatherFixtures'
import { nightAmount, ordinaryDay } from './daylight'
import { parseWeather } from './weatherData'

const at = (time: string) => Date.parse(`2026-10-03T${time}:00Z`) / 1000
const sun = { sunrise: at('06:00'), sunset: at('18:00') }

describe('daylight', () => {
  it.each([
    ['00:00', 1], ['05:44', 1], ['06:00', .5], ['06:15', 0], ['12:00', 0], ['17:45', 0], ['18:00', .5], ['18:16', 1], ['23:59', 1],
  ])('at %s the night amount is %d', (time, amount) => expect(nightAmount(at(time), sun)).toBeCloseTo(amount, 1))
  it('still works for the following and previous days', () => {
    for (const days of [-2, -1, 1, 3]) {
      expect(nightAmount(at('12:00') + days * 86_400, sun)).toBe(0)
      expect(nightAmount(at('00:00') + days * 86_400, sun)).toBe(1)
    }
  })
  it('handles a day that crosses midnight UTC', () => {
    const honolulu = { sunrise: at('16:20'), sunset: at('16:20') + 42_600 } // sets at 04:10 UTC
    expect(nightAmount(at('23:00'), honolulu)).toBe(0)
    expect(nightAmount(at('02:00'), honolulu)).toBe(0)
    expect(nightAmount(at('10:00'), honolulu)).toBe(1)
  })
  it.each([undefined, {}, { sunrise: 0, sunset: 0 }, { sunrise: 5, sunset: 1 }, { sunrise: 'x', sunset: 2 }])('falls back to local clock hours for %j', (sys) => {
    const weather = parseWeather({ ...fullWeather(), sys }, johor) // UTC+8
    expect(weather.sun).toBeNull()
    expect(nightAmount(at('04:00'), ordinaryDay(weather.utcOffset!))).toBe(0) // 12:00
    expect(nightAmount(at('14:00'), ordinaryDay(weather.utcOffset!))).toBe(1) // 22:00
  })
})
