const DAY = 86_400
/** The sky changes from day to night over half an hour, centred on sunrise and sunset. */
const TWILIGHT = 1_800

export type Sun = { sunrise: number; sunset: number }

/** How dark it is, from 0 (day) to 1 (night). Works for any later day too, as sunrise barely moves. */
export function nightAmount(now: number, { sunrise, sunset }: Sun): number {
  const length = sunset - sunrise
  const sinceSunrise = (((now - sunrise) % DAY) + DAY) % DAY
  // Distance to the nearest edge of the day: positive while the sun is up.
  const light = sinceSunrise < length ? Math.min(sinceSunrise, length - sinceSunrise)
    : -Math.min(sinceSunrise - length, DAY - sinceSunrise)
  return Math.min(1, Math.max(0, .5 - light / TWILIGHT))
}

/** An ordinary day from 7:00 to 19:00, for places without a usable sunrise. The offset is in seconds from UTC. */
export const ordinaryDay = (utcOffset: number): Sun => ({ sunrise: 7 * 3_600 - utcOffset, sunset: 19 * 3_600 - utcOffset })
