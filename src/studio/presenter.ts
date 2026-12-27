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

export type Action = 'idle' | 'jump' | 'show' | 'talk' | 'puzzled' | 'dizzy' | 'nap'
export type Pose = { frame: Frame; lift: number }

const cycle = <T,>(items: readonly T[], step: number): T => items[Math.floor(step) % items.length]!
const IDLE = [['idleInLeft', 'idleIn', 'idleInRight'], ['idleOutLeft', 'idleOut', 'idleOutRight']] as const
const TALK = ['talkWide', 'talkSmall', 'talkLow', 'idleIn', 'talkSmall', 'talkWide', 'idleInRight'] as const
const NAP = ['nap0', 'nap1', 'nap2', 'nap3', 'nap4', 'nap5', 'nap6'] as const
/** Seconds each action lasts before she rests again. A nap lasts until something wakes her. */
const LENGTH: Record<Action, number> = { idle: Infinity, jump: 1.9, show: 2.6, talk: 3.2, puzzled: 3, dizzy: Infinity, nap: Infinity }

export const isOver = (action: Action, elapsed: number) => elapsed >= LENGTH[action]

function idle(clock: number): Pose {
  if (clock % 4.2 > 3.9 && clock % 4.2 < 4.05) return { frame: 'blink', lift: 0 }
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

/** The one frame that stands for an action when motion is reduced. */
const STILL: Record<Action, Frame> = { idle: 'idleIn', jump: 'cheer', show: 'show', talk: 'talkWide', puzzled: 'puzzled', dizzy: 'dizzy1', nap: 'nap3' }

export function poseAt(action: Action, elapsed: number, clock: number, still: boolean): Pose {
  if (still) return { frame: STILL[action], lift: 0 }
  switch (action) {
    case 'jump': return jump(elapsed)
    case 'show': return { frame: cycle(['show', 'showLow'] as const, elapsed / .4), lift: 0 }
    case 'talk': return { frame: cycle(TALK, elapsed / .13), lift: 0 }
    case 'puzzled': return { frame: cycle(['puzzled', 'puzzledLow'] as const, elapsed / .5), lift: 0 }
    case 'dizzy': return { frame: cycle(['dizzy0', 'dizzy1', 'dizzy2', 'dizzy1'] as const, elapsed / .4), lift: 0 }
    case 'nap': return nap(elapsed)
    case 'idle': return idle(clock)
  }
}
