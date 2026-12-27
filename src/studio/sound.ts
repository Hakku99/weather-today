import type { Sky } from '../types/weather'
import type { Screen } from './stage'
import { INTERVAL, OPENING } from './sky'

// Weather you can hear, made from noise in the browser: no audio files.
export type Ambience = 'rain' | 'storm' | 'wind' | 'breeze' | 'birds' | 'crickets' | 'hiss' | null

export function ambienceOf(screen: Screen, sky: Sky | undefined, night: number): Ambience {
  if (screen === 'bars') return 'hiss'
  if (screen !== 'data') return null
  if (sky === 'clear') return night > .5 ? 'crickets' : 'birds'
  return sky === 'rain' ? 'rain' : sky === 'thunder' ? 'storm' : sky === 'snow' || sky === 'mist' ? 'wind' : sky === 'clouds' ? 'breeze' : null
}

/** Seconds until the next lightning, and the thunder with it, for a storm that appeared `elapsed` seconds ago. */
export function untilStrike(elapsed: number): number {
  if (elapsed < OPENING[0]) return OPENING[0] - elapsed
  return OPENING[1] + Math.max(0, Math.floor((elapsed - OPENING[1]) / INTERVAL) + 1) * INTERVAL - elapsed
}

const SECONDS = 5
const FADE = .8

function whiteNoise(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, SECONDS * ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

/** Single drops, which tell rain from plain hiss. Each is a tick of noise: drops with a pitch sound like a stream.
    They wrap around, so the loop has no seam. */
function drops(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, SECONDS * ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let drop = 0; drop < SECONDS * 70; drop++) {
    const start = Math.floor(Math.random() * data.length)
    const loudness = Math.random() ** 3
    const decay = (.0005 + Math.random() * .002) * ctx.sampleRate
    for (let i = 0; i < decay * 6; i++) data[(start + i) % data.length]! += loudness * (Math.random() * 2 - 1) * Math.exp(-i / decay)
  }
  return buffer
}

const between = (low: number, high: number) => low + Math.random() * (high - low)

type Note = { at: number; length: number; from: number; to: number; level: number }
/** The voices of animals, note by note. They wrap around like the drops. A `rough` voice trembles and has an overtone. */
function voices(ctx: BaseAudioContext, seconds: number, notes: Note[], rough: boolean) {
  const buffer = ctx.createBuffer(1, seconds * ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (const { at, length, from, to, level } of notes) {
    const count = Math.floor(length * ctx.sampleRate)
    const start = Math.floor(at * ctx.sampleRate)
    let phase = 0
    let tremble = 0
    for (let i = 0; i < count; i++) {
      const t = i / count
      if (rough) tremble = tremble * .995 + between(-.004, .004)
      phase += 2 * Math.PI * (from + (to - from) * t) * (1 + tremble) / ctx.sampleRate
      data[(start + i) % data.length]! += level * (rough
        ? Math.min(1, t / .15) * (1 - t) ** 1.5 * (Math.sin(phase) + .12 * Math.sin(2 * phase))
        : Math.sin(Math.PI * t) ** 2 * Math.sin(phase))
    }
  }
  return buffer
}

/** A few birds that take turns: each call repeats one whistle, with a pause before the next call. */
function birdCalls(seconds: number): Note[] {
  const notes: Note[] = []
  for (let at = .6; at < seconds - 1.5; at += between(1.6, 4)) {
    const from = between(2400, 4200)
    const to = from * between(.75, 1.35)
    const length = between(.07, .15)
    const level = between(.4, 1)
    const repeats = Math.floor(between(2, 6))
    for (let i = 0; i < repeats; i++) notes.push({ at: at + i * (length + .06), length, from, to, level })
  }
  return notes
}

/** A meadow of crickets at different distances. Each keeps its own pitch and pace, but never exactly. */
function cricketChirps(seconds: number): Note[] {
  const notes: Note[] = []
  for (let cricket = 0; cricket < 9; cricket++) {
    const pitch = between(3500, 4700)
    const pace = between(.55, 1.3)
    const level = cricket ? between(.08, .4) : .6
    const pulses = Math.floor(between(3, 6))
    for (let start = Math.random() * pace; start < seconds; start += pace * between(.85, 1.2)) {
      // Now and then one falls silent for a moment.
      if (Math.random() < .12) { start += between(.5, 2); continue }
      const loudness = level * between(.6, 1)
      for (let i = 0; i < pulses; i++) {
        const tone = pitch * between(.985, 1.015)
        notes.push({ at: start + i * between(.03, .036), length: between(.02, .028), from: tone * 1.03, to: tone * .97, level: loudness * (.5 + .5 * (i + 1) / pulses) })
      }
    }
  }
  return notes
}

/** Open air: mostly the soft, dull echo of trees and ground, which blends the voices together. */
function outdoors(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const echo = ctx.createBuffer(2, 1.4 * ctx.sampleRate, ctx.sampleRate)
  for (const side of [0, 1]) {
    const data = echo.getChannelData(side)
    for (let i = 0; i < data.length; i++) data[i] = between(-1, 1) * Math.exp(-i / (.28 * ctx.sampleRate))
  }
  const entry = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 5000 })
  entry.connect(new GainNode(ctx, { gain: .45 })).connect(out)
  entry.connect(new ConvolverNode(ctx, { buffer: echo })).connect(new GainNode(ctx, { gain: 1.2 })).connect(out)
  return entry
}

/** Connects everything one ambience needs to `out`, and returns the sources to stop later. */
export function playAmbience(ctx: BaseAudioContext, out: AudioNode, ambience: Exclude<Ambience, null>): AudioScheduledSourceNode[] {
  const noise = whiteNoise(ctx)
  const target = ambience === 'crickets' ? outdoors(ctx, out) : out
  const sources: AudioScheduledSourceNode[] = []
  const loop = (buffer: AudioBuffer, level: number, ...filters: [BiquadFilterType, number][]) => {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const nodes = filters.map(([type, frequency]) => new BiquadFilterNode(ctx, { type, frequency }))
    const gain = new GainNode(ctx, { gain: level })
    const chain = [source, ...nodes, gain, target]
    chain.slice(1).forEach((node, i) => chain[i]!.connect(node))
    source.start()
    sources.push(source)
    return { filter: nodes[0]!, gain }
  }
  const sway = (target: AudioParam, frequency: number, depth: number) => {
    const wave = new OscillatorNode(ctx, { frequency })
    wave.connect(new GainNode(ctx, { gain: depth })).connect(target)
    wave.start()
    sources.push(wave)
  }
  if (ambience === 'rain' || ambience === 'storm') {
    const strength = ambience === 'storm' ? 1.4 : 1
    loop(noise, .07 * strength, ['highpass', 500], ['lowpass', 5200])
    loop(noise, .03 * strength, ['lowpass', 350])
    loop(drops(ctx), .3 * strength, ['highpass', 1000], ['lowpass', 6500])
  } else if (ambience === 'wind') {
    const { filter, gain } = loop(noise, .16, ['bandpass', 420], ['lowpass', 900])
    sway(filter.frequency, .11, 190)
    sway(gain.gain, .07, .08)
  } else if (ambience === 'breeze') {
    // Barely there: it comes and goes, but a narrow band that moves would howl like the wind.
    const { gain } = loop(noise, .035, ['lowpass', 450], ['highpass', 80])
    loop(noise, .002, ['highpass', 1500], ['lowpass', 4000])
    sway(gain.gain, .04, .02)
  } else if (ambience === 'birds') {
    loop(voices(ctx, 24, birdCalls(24), false), .055)
    loop(noise, .02, ['bandpass', 500])
  } else if (ambience === 'crickets') {
    loop(voices(ctx, 12, cricketChirps(12), true), .3)
    loop(noise, .012, ['bandpass', 400])
  } else {
    loop(noise, .03, ['highpass', 1800], ['lowpass', 8000])
  }
  return sources
}

/** One roll of thunder: a dull, distant boom that rolls away before the next lightning. */
export function playThunder(ctx: BaseAudioContext, out: AudioNode, at: number) {
  const source = ctx.createBufferSource()
  source.buffer = whiteNoise(ctx)
  const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 280 })
  filter.frequency.setValueAtTime(280, at)
  filter.frequency.exponentialRampToValueAtTime(70, at + 3.5)
  const gain = new GainNode(ctx, { gain: 0 })
  gain.gain.setValueAtTime(0, at)
  for (const [time, level] of [[.05, 1], [.4, .5], [.8, 1], [1.4, .5], [2, .8], [4.8, 0]] as const) gain.gain.linearRampToValueAtTime(level, at + time)
  source.connect(filter).connect(gain).connect(out)
  source.start(at, 0, 4.9)
}

export type Sound = {
  /** Call again when the same storm is shown again, because its lightning starts over too. */
  play: (ambience: Ambience) => void
  turn: (on: boolean) => void
  destroy: () => void
}

/** Browsers allow sound only after a click or key press, so a saved "on" waits for the first one. */
export function createSound(on: boolean): Sound {
  let wanted = on
  let ambience: Ambience = null
  let shownAt = 0
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let current: { bus: GainNode; sources: AudioScheduledSourceNode[] } | null = null
  let timer = 0

  function fadeOut() {
    if (!ctx || !current) return
    current.bus.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4)
    for (const source of current.sources) source.stop(ctx.currentTime + FADE * 1.5)
    current = null
  }
  function change() {
    fadeOut()
    if (!ctx || !master || !ambience) return
    const bus = new GainNode(ctx, { gain: 0 })
    bus.connect(master)
    bus.gain.setTargetAtTime(1, ctx.currentTime, FADE / 4)
    current = { bus, sources: playAmbience(ctx, bus, ambience) }
  }
  // `after` skips the thunder that just rolled, in case its timer ran a little early.
  function waitForThunder(after = 0) {
    window.clearTimeout(timer)
    if (!ctx || ambience !== 'storm') return
    timer = window.setTimeout(() => {
      // Nothing may pile up while a hidden tab holds the sound.
      if (ctx?.state === 'running' && current) playThunder(ctx, current.bus, ctx.currentTime)
      waitForThunder(.1)
    }, (untilStrike((performance.now() - shownAt) / 1000 + after) + after) * 1000)
  }
  function start() {
    if (ctx || !window.AudioContext) return
    ctx = new AudioContext()
    master = new GainNode(ctx, { gain: .8 })
    master.connect(ctx.destination)
    change()
    waitForThunder()
  }
  function stop() {
    window.clearTimeout(timer)
    const ending = ctx
    fadeOut()
    ctx = null
    if (ending) window.setTimeout(() => { void ending.close() }, FADE * 1000)
  }
  function unlock() {
    if (!wanted) return
    if (!ctx) start()
    else if (ctx.state !== 'running') void ctx.resume()
  }
  function hush() { void (document.hidden ? ctx?.suspend() : ctx?.resume()) }

  for (const type of ['click', 'keydown'] as const) window.addEventListener(type, unlock)
  document.addEventListener('visibilitychange', hush)
  return {
    play(next) {
      shownAt = performance.now()
      if (next !== ambience) { ambience = next; change() }
      waitForThunder()
    },
    turn(next) {
      wanted = next
      if (next) start()
      else stop()
    },
    destroy() {
      wanted = false
      stop()
      for (const type of ['click', 'keydown'] as const) window.removeEventListener(type, unlock)
      document.removeEventListener('visibilitychange', hush)
    },
  }
}
