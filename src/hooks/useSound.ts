import { useEffect, useRef, useState } from 'react'
import { createSound, type Ambience, type Sound } from '../studio/sound'

export const SOUND_KEY = 'weather-today.sound.v1'

// Silent unless the visitor chose otherwise.
function readPreference(): boolean {
  try { return localStorage.getItem(SOUND_KEY) === 'on' } catch { return false }
}

/** `cue` changes whenever the studio shows something again, like the cue of its presenter. */
export function useSound(ambience: Ambience, cue: unknown) {
  const [{ on, warning }, setPreference] = useState(() => ({ on: readPreference(), warning: '' }))
  const sound = useRef<Sound | null>(null)

  useEffect(() => {
    sound.current = createSound(readPreference())
    return () => { sound.current?.destroy(); sound.current = null }
  }, [])
  useEffect(() => { sound.current?.play(ambience) }, [ambience, cue])

  function toggle() {
    let warning = ''
    try { localStorage.setItem(SOUND_KEY, on ? 'off' : 'on') } catch { warning = 'Sound preference could not be saved. It will apply for this session only.' }
    setPreference({ on: !on, warning })
    sound.current?.turn(!on)
  }

  return { on, warning, toggle }
}
