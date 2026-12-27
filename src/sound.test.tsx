import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { SOUND_KEY } from './hooks/useSound'
import { boltAt } from './studio/sky'
import { ambienceOf, untilStrike } from './studio/sound'

describe('weather sounds', () => {
  it('gives every sky a sound', () => {
    const skies = ['rain', 'thunder', 'snow', 'mist', 'clear', 'clouds'] as const
    expect(skies.map(sky => ambienceOf('data', sky, 0))).toEqual(['rain', 'storm', 'wind', 'wind', 'birds', 'breeze'])
    expect(ambienceOf('data', 'clear', 1)).toBe('crickets')
    expect(ambienceOf('bars', undefined, 0)).toBe('hiss')
    expect(ambienceOf('static', undefined, 0)).toBeNull()
  })
  it('lets the thunder crack at the moment each lightning strikes', () => {
    const cracks: number[] = []
    for (let time = 0; time < 30;) cracks.push(time += untilStrike(time + .1) + .1)
    expect(cracks.slice(0, 4).map(crack => crack.toFixed(2))).toEqual(['0.15', '1.10', '8.10', '15.10'])
    for (const crack of cracks) {
      expect(boltAt(crack - .01), `before ${crack}s`).toBeNull()
      expect(boltAt(crack + .01), `at ${crack}s`).not.toBeNull()
    }
  })
  it('is off until the visitor turns it on, and remembers that', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    const button = () => screen.getByRole('button', { name: 'Weather sounds' })
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    await user.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem(SOUND_KEY)).toBe('on')
    unmount()
    render(<App />)
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    await user.click(button())
    expect(localStorage.getItem(SOUND_KEY)).toBe('off')
  })
})
