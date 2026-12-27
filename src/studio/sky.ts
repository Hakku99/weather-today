import type { Sky } from '../types/weather'

// The weather outside the two studio windows, in studio pixels.
export const WIDTH = 544
export const HEIGHT = 312
const PANE = { width: 102, height: 232 }
const RIGHT = WIDTH - PANE.width

type Color = readonly [number, number, number]
type Look = {
  /** Day top, day horizon, night top, night horizon. */
  gradient: readonly [Color, Color, Color, Color]
  clouds: number
  cloudTop: number
  cloud: readonly [Color, Color]
  /** Light lost through the glass by day and by night. */
  tint?: { color: string; day: number; night: number }
}

const hex = (value: string): Color => [1, 3, 5].map(at => parseInt(value.slice(at, at + 2), 16)) as unknown as Color
const gradient = (...stops: [string, string, string, string]) => stops.map(hex) as unknown as Look['gradient']
const cloud = (day: string, night: string) => [hex(day), hex(night)] as const

const LOOKS: Record<Sky, Look> = {
  clear: { gradient: gradient('#1fa9ee', '#a9e4fb', '#141a4e', '#3d3a86'), clouds: 3, cloudTop: 84, cloud: cloud('#ffffff', '#5b61a6') },
  clouds: { gradient: gradient('#7fb4dc', '#d3e6f2', '#232a5e', '#4a4a86'), clouds: 9, cloudTop: 36, cloud: cloud('#ffffff', '#5f68ab'), tint: { color: '#7f93b4', day: .12, night: .05 } },
  rain: { gradient: gradient('#6b84a8', '#a9bccf', '#1a2148', '#3a4370'), clouds: 13, cloudTop: 12, cloud: cloud('#93a5bd', '#39426f'), tint: { color: '#3c4f78', day: .3, night: .16 } },
  thunder: { gradient: gradient('#46507c', '#8088a8', '#11153a', '#2f3260'), clouds: 14, cloudTop: 12, cloud: cloud('#5d668e', '#2a2f58'), tint: { color: '#232a58', day: .46, night: .28 } },
  snow: { gradient: gradient('#a3b7d0', '#e6eef6', '#2b3566', '#5c6798'), clouds: 11, cloudTop: 36, cloud: cloud('#eef3f9', '#7683b4'), tint: { color: '#eef4fb', day: .34, night: .12 } },
  mist: { gradient: gradient('#b7c3cd', '#e2e8ea', '#343c60', '#626a8c'), clouds: 6, cloudTop: 36, cloud: cloud('#eef2f3', '#7780a2') },
}

const mix = (a: Color, b: Color, amount: number): Color => [0, 1, 2].map(i => a[i]! + (b[i]! - a[i]!) * amount) as unknown as Color
const css = (color: Color) => `rgb(${color.map(Math.round).join(' ')})`

// Fixed pseudo-random scatter, so every frame agrees on where the drops are.
const noise = (seed: number) => { const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453; return value - Math.floor(value) }
const SPECKS = Array.from({ length: 260 }, (_, i) => ({
  x: Math.floor(noise(i) * WIDTH), y: Math.floor(noise(i + 500) * 236), speed: 2 + i % 3,
}))

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color
  for (let row = -radius; row <= radius; row++) {
    const half = Math.round(Math.sqrt(radius * radius - row * row))
    ctx.fillRect(Math.round(x) - half, Math.round(y) + row, half * 2, 1)
  }
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, light: string, shade: string) {
  const puffs = [[0, 0, 9], [13, -6, 12], [28, -1, 10], [40, 3, 6]] as const
  for (const [dx, dy, r] of puffs) disc(ctx, x + dx * scale, y + dy * scale + 2, Math.round(r * scale), shade)
  for (const [dx, dy, r] of puffs) disc(ctx, x + dx * scale, y + dy * scale - 1, Math.round(r * scale) - 1, light)
}

// Two quick strikes when a storm appears, then one every 7s. Each strike blinks twice,
// which stays below the three flashes per second allowed by WCAG 2.3.1.
export const OPENING = [.15, 1.1] as const
export const INTERVAL = 7
const BOLT_X = [82, 470, 14, 506] as const
export function boltAt(elapsed: number): number | null {
  if (elapsed < OPENING[0]) return null
  const later = elapsed >= OPENING[1]
  const repeats = later ? Math.floor((elapsed - OPENING[1]) / INTERVAL) : 0
  const phase = elapsed - (later ? OPENING[1] + repeats * INTERVAL : OPENING[0])
  const lit = phase < .1 || (phase > .2 && phase < .42)
  return lit ? BOLT_X[((later ? 1 : 0) + repeats) % BOLT_X.length]! : null
}

/** Behind the window frames: sky, sun or moon, stars and clouds. `night` runs from 0 to 1. */
export function drawSky(ctx: CanvasRenderingContext2D, sky: Sky, night: number, clock: number, still: boolean) {
  const look = LOOKS[sky]
  const top = mix(look.gradient[0], look.gradient[2], night)
  const horizon = mix(look.gradient[1], look.gradient[3], night)
  const dark = night > .5
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, PANE.width, PANE.height)
  ctx.rect(RIGHT, 0, PANE.width, PANE.height)
  ctx.clip()
  // Wide bands instead of a smooth gradient keep the pixel-art look.
  for (let y = 0; y < PANE.height; y += 12) {
    ctx.fillStyle = css(mix(top, horizon, Math.min(1, y / 12 / 14)))
    ctx.fillRect(0, y, WIDTH, 12)
  }
  if (dark && (sky === 'clear' || sky === 'clouds')) {
    ctx.fillStyle = '#fff6c8'
    SPECKS.slice(0, sky === 'clear' ? 90 : 25).forEach(({ x, y }, i) => {
      const size = i % 6 ? 1 : 2
      if (y < 140 && (still || Math.sin(clock * 2 + i * 1.7) > -.8)) ctx.fillRect(x, y, size, size)
    })
  }
  if (sky === 'clear') {
    disc(ctx, 86, dark ? 56 : 58, dark ? 13 : 17, dark ? '#ffe48a' : '#fff0a8')
    disc(ctx, dark ? 92 : 86, dark ? 52 : 58, dark ? 11 : 13, dark ? css(mix(top, horizon, .35)) : '#ffd648')
  }
  const light = mix(...look.cloud, night)
  for (let i = 0; i < look.clouds; i++) {
    const drift = (i * 97 + clock * (2 + i % 3 * 1.6)) % 680 - 70
    drawCloud(ctx, drift, look.cloudTop + i * 29 % 78, .9 + i % 3 * .25, css(light), css(mix(light, top, .35)))
  }
  ctx.restore()
}

/** On the glass: tint, rain, snow, fog and lightning. The caller clips it to the panes. */
export function drawGlass(ctx: CanvasRenderingContext2D, sky: Sky, night: number, clock: number, bolt: number | null) {
  const dark = night > .5
  const fill = (color: string, alpha: number) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.fillRect(0, 0, WIDTH, PANE.height)
    ctx.globalAlpha = 1
  }
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  const { tint } = LOOKS[sky]
  if (tint) fill(tint.color, dark ? tint.night : tint.day)

  if (sky === 'mist') {
    ctx.fillStyle = dark ? '#6d769a' : '#e6ecee'
    for (let y = 30; y < PANE.height; y += 6) {
      ctx.globalAlpha = Math.min(dark ? .62 : .82, .12 + (y - 30) / 220 + .08 * Math.sin(y * .21 + clock * .5))
      ctx.fillRect(0, y, WIDTH, 6)
    }
    ctx.globalAlpha = 1
  }
  if (sky === 'rain' || sky === 'thunder') {
    SPECKS.slice(0, sky === 'thunder' ? 260 : 190).forEach(({ x, y, speed }, i) => {
      const fallen = (y + clock * (110 + speed * 30)) % 236
      ctx.fillStyle = i % 3 ? (dark ? '#8fb0ee' : '#dcecff') : (dark ? '#c3d6ff' : '#ffffff')
      ctx.fillRect(Math.round(x - (sky === 'thunder' ? fallen * .12 : 0)), Math.round(fallen), 1, i % 3 ? 5 : 8)
    })
  }
  if (sky === 'snow') {
    ctx.fillStyle = '#ffffff'
    SPECKS.slice(0, 190).forEach(({ x, y, speed }, i) => {
      const size = [3, 1, 2, 2][i % 4]!
      ctx.fillRect(Math.round(x + 5 * Math.sin(clock * .8 + i)), Math.round((y + clock * (9 + speed * 6)) % 236), size, size)
    })
    // Snow settled on the sills, following their perspective.
    ctx.fillStyle = dark ? '#c6d2f2' : '#ffffff'
    for (let x = 0; x < WIDTH; x++) {
      const depth = 5 + Math.round(2 * Math.sin(x / 7) + Math.sin(x / 3.1))
      ctx.fillRect(x, Math.round(226 - Math.min(x, WIDTH - 1 - x) * .13) - depth, 1, depth + 4)
    }
  }
  if (sky === 'clear' && !dark) {
    ctx.globalAlpha = .16
    ctx.fillStyle = '#ffffff'
    for (const left of [-20, 8, 60, 450, 478, 530]) {
      for (let y = 0; y < PANE.height; y++) ctx.fillRect(left + Math.round((PANE.height - y) * .28), y, left % 3 ? 12 : 5, 1)
    }
    ctx.globalAlpha = 1
  }
  if (bolt !== null) {
    fill('#fffbe0', .26)
    for (const [glow, color] of [[2, '#b9a7ff'], [0, '#fffbd0']] as const) {
      ctx.fillStyle = color
      ctx.globalAlpha = glow ? .75 : 1
      let x = bolt
      let y = 28
      for (const [dx, length] of [[0, 24], [-7, 21], [6, 6], [-6, 24], [5, 5], [-6, 26]] as const) {
        ctx.fillRect(Math.min(x, x + dx) - glow, y - glow, Math.abs(dx) + 3 + glow * 2, 2 + glow * 2)
        x += dx
        ctx.fillRect(x - glow, y - glow, 3 + glow * 2, length + glow * 2)
        y += length
      }
    }
    ctx.globalAlpha = 1
  }
}
