import { describe, expect, it } from 'vitest'
import { placeName, translator, zh } from './i18n'
import { adviceFor } from './studio/lines'
import { johor } from './test/weatherFixtures'
import type { Day, Sky } from './types/weather'

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./test/**', '!./i18n.ts'], { query: '?raw', import: 'default', eager: true })
const code = Object.values(sources).join('\n')

describe('translations', () => {
  it('covers every phrase the interface can show', () => {
    const phrases = [
      ...code.matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g), ...code.matchAll(/\bt\("([^"]+)"/g),
      ...code.matchAll(/WeatherError\('([^']+)'\)/g), ...code.matchAll(/(?:message|announcement|error): '([^']+)'/g),
      // Warnings and the presenter's lines are constants: any quoted sentence counts.
      ...code.matchAll(/'([A-Z][^'\n]*\s[^'\n]*[.!?])'/g),
    ].map(match => match[1]!)
    expect(phrases.length).toBeGreaterThan(50)
    // Developer-facing text and code values that never reach the page.
    const internal = new Set(['Application root is missing.', 'puzzled'])
    expect([...new Set(phrases)].filter(phrase => !(phrase in zh) && !internal.has(phrase))).toEqual([])
  })
  it('keeps every placeholder', () => {
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const [english, chinese] of Object.entries(zh)) expect(holes(chinese), english).toEqual(holes(english))
  })
  it('fills values and falls back to English', () => {
    expect(translator('zh')('Weather loaded for {place}.', { place: '新山' })).toBe('已载入 新山 的天气。')
    expect(translator('zh')('Unknown phrase')).toBe('Unknown phrase')
    expect(translator('en')('Weather loaded for {place}.', { place: 'Johor' })).toBe('Weather loaded for Johor.')
  })
  it('names places in the chosen language', () => {
    expect(placeName(johor, 'en')).toBe('Johor Bahru, MY')
    expect(placeName(johor, 'zh')).toBe('Johor Bahru, 马来西亚')
    expect(placeName({ ...johor, cityZh: '新山' }, 'zh')).toBe('新山, 马来西亚')
  })
})

describe('presenter advice', () => {
  const day = (sky: Sky, temperature: number, feelsLike: number | null = null) => ({ sky, temperature, feelsLike }) as Day
  it.each([
    [day('thunder', 38), 'Thunder'], [day('snow', -5), 'Snow'], [day('rain', 28), 'umbrella'], [day('rain', 33, 37), 'very hot'],
    [day('clear', 3), 'cold'], [day('clouds', 8, 4), 'cold'], [day('clear', 24), 'Clear skies'], [day('mist', 15), 'Visibility'],
  ])('puts the most important advice first %#', (value, expected) => expect(adviceFor(value)).toContain(expected))
})
