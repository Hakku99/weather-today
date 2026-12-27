import type { Sky } from '../types/weather'

// presenter.png: one row of 160x206 frames, all built from the same master sprite.
// `head` is how far the head moves in that frame, so one hair clip layer fits every pose.
export const FRAME = { width: 160, height: 206, footX: 80, footY: 186 }
const FRAMES = {
  idleInLeft: [0, 0], idleIn: [0, 0], idleInRight: [0, 0], idleOutLeft: [0, 1], idleOut: [0, 1], idleOutRight: [0, 1],
  blink: [0, 0], talkWide: [0, 0], talkLow: [0, 1], talkSmall: [0, 0], show: [0, 0], showLow: [0, 1], puzzled: [0, 0], puzzledLow: [0, 1],
  dip: [0, 5], crouch: [0, 9], rise: [0, 0], peak: [0, 0], fall: [0, 0], cheer: [0, 0],
  nap0: [-6, 3], nap1: [-4, 2], nap2: [-2, 1], nap3: [0, 0], nap4: [2, 1], nap5: [4, 2], nap6: [6, 3], startled: [0, 0],
  dizzy0: [-2, 1], dizzy1: [0, 0], dizzy2: [2, 1],
  lookLeft: [0, 0], lookRight: [0, 0], hum0: [-4, 2], hum1: [-2, 1], hum2: [0, 0], hum3: [2, 1], hum4: [4, 2],
  yawnStart: [0, 0], yawnWide: [0, 0], yawnCover: [0, 0], yawnCoverLow: [0, 1],
  bowHold: [0, 1], bowTug: [0, 1], bowSmile: [0, 0], rainCatch: [0, 0], rainCatchLow: [0, 1], sunShade: [0, 0],
  coldRub: [0, 0], coldRubLow: [0, 1], flinch: [0, 4],
} satisfies Record<string, [number, number]>
export type Frame = keyof typeof FRAMES
const ORDER = Object.keys(FRAMES)
export const frameIndex = (frame: Frame) => ORDER.indexOf(frame)
export const headOffset = (frame: Frame) => FRAMES[frame]

// hair-clips.png: one 32x30 cell per weather, plus the moon for clear nights.
export const CLIPS: (Sky | 'moon')[] = ['clear', 'moon', 'clouds', 'rain', 'thunder', 'snow', 'mist']
export const CLIP = { width: 32, height: 30, x: 3, y: -139 }

// The dizzy frames have no eyes: spirals turn in their place. Both centres are relative to the feet.
export const SPIRAL = { radius: 8, left: -13, right: 14, y: -101 }
const PITCH = 4.5
/** Whether a pixel is on the line of a spiral that has made `turns` turns. Turning it winds the line inwards. */
export function onSpiral(dx: number, dy: number, turns: number): boolean {
  const distance = Math.hypot(dx, dy)
  if (distance > SPIRAL.radius + .4) return false
  const phase = distance / PITCH - Math.atan2(dy, dx) / (2 * Math.PI) + turns
  return phase - Math.floor(phase) < .5
}

/** Small things she does on her own while nobody needs her. */
const PASTIMES = ['look', 'hum', 'yawn', 'bow', 'catchRain', 'shadeEyes', 'warmHands', 'flinch'] as const
export type Pastime = typeof PASTIMES[number]
export type Action = 'idle' | 'jump' | 'show' | 'talk' | 'puzzled' | 'dizzy' | 'nap' | Pastime
export type Pose = { frame: Frame; lift: number }

const cycle = <T,>(items: readonly T[], step: number): T => items[Math.floor(step) % items.length]!
const IDLE = [['idleInLeft', 'idleIn', 'idleInRight'], ['idleOutLeft', 'idleOut', 'idleOutRight']] as const
const TALK = ['talkWide', 'talkSmall', 'talkLow', 'idleIn', 'talkSmall', 'talkWide', 'idleInRight'] as const
const HUM = ['hum0', 'hum1', 'hum2', 'hum3', 'hum4'] as const
const NAP = ['nap0', 'nap1', 'nap2', 'nap3', 'nap4', 'nap5', 'nap6'] as const
/** Seconds each action lasts before she rests again. A nap lasts until something wakes her. */
const LENGTH: Record<Action, number> = { idle: Infinity, jump: 1.9, show: 2.6, talk: 3.2, puzzled: 3, dizzy: Infinity, nap: Infinity, look: 2.5, hum: 4, yawn: 2.6, bow: 2.6, catchRain: 3, shadeEyes: 2.6, warmHands: 3, flinch: 1.6 }

export const isOver = (action: Action, elapsed: number) => elapsed >= LENGTH[action]

const YAWN_AFTER = 30
export const isPastime = (action: Action): action is Pastime => (PASTIMES as readonly Action[]).includes(action)
/** What the weather outside makes her do now and then. The moon does not dazzle her, and lightning makes her flinch on its own. */
export function weatherPastime(sky: Sky, night: number): Pastime | null {
  switch (sky) {
    case 'rain': return 'catchRain'
    case 'snow': return 'warmHands'
    case 'clear': return night < .5 ? 'shadeEyes' : null
    default: return null
  }
}
/** Seconds of plain breathing before the next pastime. `random` is from 0 to 1. */
export const pastimeDelay = (random: number) => 8 + random * 7
/** Never the same one twice in a row. Yawning is a sign that a nap is near, so it waits until she has been alone for a while. */
export function pickPastime(last: Pastime | null, alone: number, random: number, weather: Pastime | null): Pastime {
  if (alone > YAWN_AFTER && last !== 'yawn') return 'yawn'
  const choices = (['look', 'hum', 'bow', weather] as const).filter(pastime => pastime !== null && pastime !== last)
  return choices[Math.floor(random * choices.length)]!
}

/** One blink in every 4.25 s, at an uneven moment, so two blinks are 2.5 to 6 s apart. */
export function isBlinking(clock: number): boolean {
  const slot = Math.floor(clock / 4.25)
  const noise = Math.sin(slot * 12.9898) * 43758.5453
  const start = 1 + (noise - Math.floor(noise)) * 1.75
  const t = clock - slot * 4.25
  return t >= start && t < start + .15
}

function idle(clock: number): Pose {
  if (isBlinking(clock)) return { frame: 'blink', lift: 0 }
  // Breathing, with the hair tails following a beat later.
  return { frame: IDLE[Math.floor(clock / .8) % 2 ? 1 : 0][cycle([0, 1, 2, 1] as const, clock / .4 + .5)], lift: 0 }
}

function jump(t: number): Pose {
  if (t < .07) return { frame: 'dip', lift: 0 }
  if (t < .2) return { frame: 'crouch', lift: 0 }
  if (t < .8) {
    const p = (t - .2) / .6
    return { frame: p < .3 ? 'rise' : p < .68 ? 'peak' : 'fall', lift: Math.round(200 * p * (1 - p)) }
  }
  if (t < .92) return { frame: 'crouch', lift: 0 }
  return { frame: t < .99 ? 'dip' : 'cheer', lift: 0 }
}

function nap(t: number): Pose {
  const u = t % 7.6
  if (u < 5.4) return { frame: NAP[Math.round(3 + 3 * Math.sin(u * 2.1) * Math.min(1, .35 + u / 4))]!, lift: 0 }
  if (u < 5.75) return { frame: 'startled', lift: Math.round(9 * Math.sin((u - 5.4) / .35 * Math.PI)) }
  if (u < 6.5) return { frame: 'startled', lift: 0 }
  return { frame: u < 6.7 || (u >= 7 && u < 7.3) ? 'blink' : 'idleIn', lift: 0 }
}

function look(t: number): Frame {
  if (t < 1) return 'lookLeft'
  if (t < 1.15) return 'blink'
  return t < 2.25 ? 'lookRight' : 'idleIn'
}

function yawn(t: number): Frame {
  if (t < .35) return 'yawnStart'
  if (t < .95) return 'yawnWide'
  if (t < 2.15) return cycle(['yawnCover', 'yawnCoverLow'] as const, (t - .95) / .4)
  return t < 2.4 ? 'blink' : 'idleIn'
}

/** The one frame that stands for an action when motion is reduced, which stops all pastimes. */
const STILL: Record<Exclude<Action, Pastime>, Frame> = { idle: 'idleIn', jump: 'cheer', show: 'show', talk: 'talkWide', puzzled: 'puzzled', dizzy: 'dizzy1', nap: 'nap3' }

export function poseAt(action: Action, elapsed: number, clock: number, still: boolean): Pose {
  if (still) return { frame: isPastime(action) ? 'idleIn' : STILL[action], lift: 0 }
  switch (action) {
    case 'jump': return jump(elapsed)
    case 'show': return { frame: cycle(['show', 'showLow'] as const, elapsed / .4), lift: 0 }
    case 'talk': return { frame: cycle(TALK, elapsed / .13), lift: 0 }
    case 'puzzled': return { frame: cycle(['puzzled', 'puzzledLow'] as const, elapsed / .5), lift: 0 }
    case 'dizzy': return { frame: cycle(['dizzy0', 'dizzy1', 'dizzy2', 'dizzy1'] as const, elapsed / .4), lift: 0 }
    case 'nap': return nap(elapsed)
    case 'look': return { frame: look(elapsed), lift: 0 }
    case 'hum': return { frame: HUM[Math.round(2 + 2 * Math.sin(elapsed * Math.PI))]!, lift: 0 }
    case 'yawn': return { frame: yawn(elapsed), lift: 0 }
    case 'bow': return { frame: elapsed < 1.8 ? cycle(['bowHold', 'bowTug'] as const, elapsed / .3) : 'bowSmile', lift: 0 }
    case 'catchRain': return { frame: elapsed < .4 ? 'lookRight' : cycle(['rainCatch', 'rainCatchLow'] as const, elapsed / .5), lift: 0 }
    case 'shadeEyes': return { frame: elapsed < .15 ? 'blink' : 'sunShade', lift: 0 }
    case 'warmHands': return { frame: cycle(['coldRub', 'coldRubLow'] as const, elapsed / .2), lift: 0 }
    // She trembles at first, then stays down for a moment.
    case 'flinch': return { frame: 'flinch', lift: elapsed < .9 ? Math.floor(elapsed / .07) % 2 : 0 }
    case 'idle': return idle(clock)
  }
}
