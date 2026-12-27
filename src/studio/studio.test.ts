import { describe, expect, it } from 'vitest'
import { frameIndex, isBlinking, isOver, onSpiral, pastimeDelay, pickPastime, poseAt, SPIRAL, weatherPastime, type Action } from './presenter'
import { boltAt } from './sky'

describe('lightning', () => {
  const strikes = (seconds: number) => {
    const starts: number[] = []
    let lit = false
    for (let ms = 0; ms < seconds * 1000; ms += 10) {
      const now = boltAt(ms / 1000) !== null
      if (now && !lit) starts.push(Math.round(ms / 100) / 10)
      lit = now
    }
    return starts
  }
  it('strikes twice at once, then every 7 seconds', () => {
    const starts = strikes(23)
    expect(starts.filter((start, i) => i === 0 || start - starts[i - 1]! > .5)).toEqual([.2, 1.1, 8.1, 15.1, 22.1])
  })
  it('never flashes more than three times in any second', () => {
    const starts = strikes(30)
    for (const start of starts) expect(starts.filter(other => other >= start && other < start + 1).length).toBeLessThanOrEqual(3)
  })
})

describe('presenter', () => {
  const actions: Action[] = ['idle', 'jump', 'show', 'talk', 'puzzled', 'dizzy', 'nap', 'look', 'hum', 'yawn', 'bow', 'catchRain', 'shadeEyes', 'warmHands', 'flinch']
  it('always picks a frame that exists and never sinks into the floor', () => {
    for (const action of actions) {
      for (let t = 0; t < 20 && !isOver(action, t); t += .03) {
        const pose = poseAt(action, t, t, false)
        expect(frameIndex(pose.frame), `${action} at ${t}`).toBeGreaterThanOrEqual(0)
        expect(pose.lift).toBeGreaterThanOrEqual(0)
      }
    }
  })
  it('waits 8 to 15 seconds, then picks another pastime than the last one', () => {
    expect([pastimeDelay(0), pastimeDelay(1)]).toEqual([8, 15])
    expect([0, .4, .7, .99].map(random => pickPastime(null, 10, random, null))).toEqual(['look', 'hum', 'bow', 'bow'])
    for (const last of ['look', 'hum', 'yawn', 'bow', 'catchRain'] as const) {
      for (const alone of [10, 40]) for (const random of [0, .5, .99]) expect(pickPastime(last, alone, random, 'catchRain')).not.toBe(last)
    }
  })
  it('yawns only when she has been alone for a while', () => {
    for (const random of [0, .5, .99]) expect(pickPastime(null, 29, random, null)).not.toBe('yawn')
    expect(pickPastime('look', 31, 0, null)).toBe('yawn')
  })
  it('reacts only to the weather outside', () => {
    expect(pickPastime(null, 10, .99, weatherPastime('rain', 0))).toBe('catchRain')
    expect((['clear', 'thunder', 'snow', 'clouds', 'mist'] as const).map(sky => weatherPastime(sky, 0))).toEqual(['shadeEyes', null, 'warmHands', null, null])
    expect(weatherPastime('clear', 1)).toBeNull()
  })
  it('blinks at uneven intervals of 2.5 to 6 seconds', () => {
    const starts: number[] = []
    for (let t = 0, shut = false; t < 300; t += .01) {
      if (isBlinking(t) && !shut) starts.push(t)
      shut = isBlinking(t)
    }
    const gaps = starts.slice(1).map((start, i) => start - starts[i]!)
    expect(Math.min(...gaps)).toBeGreaterThan(2.45)
    expect(Math.max(...gaps)).toBeLessThan(6.05)
    expect(new Set(gaps.map(gap => gap.toFixed(1))).size).toBeGreaterThan(10)
  })
  it('turns the dizzy spirals, which stay inside the eyes and repeat every turn', () => {
    const at = (turns: number) => Array.from({ length: 625 }, (_, i) => onSpiral(i % 25 - 12, Math.floor(i / 25) - 12, turns))
    expect(at(.25)).not.toEqual(at(0))
    expect(at(1)).toEqual(at(0))
    expect(onSpiral(SPIRAL.radius + 1, 0, 0) || onSpiral(SPIRAL.radius + 1, 0, .5)).toBe(false)
  })
  it('holds one frame when motion is reduced', () => {
    for (const action of actions) expect(new Set([0, .4, 1, 1.7].map(t => poseAt(action, t, t, true).frame)).size).toBe(1)
  })
})
