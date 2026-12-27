import type { Day } from '../types/weather'

const BY_SKY: Record<Day['sky'], string> = {
  thunder: 'Thunder is around. Stay indoors if you can.',
  snow: 'Snow is falling. Dress warmly and watch your step.',
  rain: 'Rain is expected. Take an umbrella.',
  mist: 'Visibility is low. Take care on the road.',
  clear: 'Clear skies. A good day to go outside.',
  clouds: 'Cloudy but calm. A light jacket is enough.',
}

/** The one piece of advice that matters most for a day. */
export function adviceFor(day: Day): string {
  if (day.sky === 'thunder' || day.sky === 'snow') return BY_SKY[day.sky]
  const warmest = Math.max(day.temperature, day.feelsLike ?? -Infinity)
  if (warmest >= 35) return 'It is very hot. Drink plenty of water.'
  if (day.sky === 'rain') return BY_SKY.rain
  if (Math.min(day.temperature, day.feelsLike ?? Infinity) <= 5) return 'It is cold outside. Wear a warm coat.'
  return BY_SKY[day.sky]
}
