import { describe, expect, it } from 'vitest'
import { frameIndex, isOver, onSpiral, poseAt, SPIRAL, type Action } from './presenter'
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
  it('strikes twice at once, then every 3.5 seconds', () => {
    const starts = strikes(12)
    expect(starts.filter((start, i) => i === 0 || start - starts[i - 1]! > .5)).toEqual([.2, 1.1, 4.6, 8.1, 11.6])
  })
  it('never flashes more than three times in any second', () => {
    const starts = strikes(30)
    for (const start of starts) expect(starts.filter(other => other >= start && other < start + 1).length).toBeLessThanOrEqual(3)
  })
})

describe('presenter', () => {
  const actions: Action[] = ['idle', 'jump', 'show', 'talk', 'puzzled', 'dizzy', 'nap']
  it('always picks a frame that exists and never sinks into the floor', () => {
    for (const action of actions) {
      for (let t = 0; t < 20 && !isOver(action, t); t += .03) {
        const pose = poseAt(action, t, t, false)
        expect(frameIndex(pose.frame), `${action} at ${t}`).toBeGreaterThanOrEqual(0)
        expect(pose.lift).toBeGreaterThanOrEqual(0)
      }
    }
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
