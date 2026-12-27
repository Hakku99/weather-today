import { useEffect, useState } from 'react'
import { parseSavedLocation } from '../helpers/historyStorage'
import { samePlace } from '../helpers/weatherData'
import type { Location } from '../types/weather'

export const FAVORITES_KEY = 'weather-today.favorites.v1'
const unavailable = 'Favorites could not be saved. They will last for this session only.'

/** Null means that storage itself cannot be read. */
function read(): Location[] | null {
  let raw: string | null
  try { raw = localStorage.getItem(FAVORITES_KEY) } catch { return null }
  try {
    const saved: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(saved) ? saved.map(parseSavedLocation).filter(location => location !== null) : []
  } catch { return [] }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState(() => read() ?? [])
  const [warning, setWarning] = useState('')

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === FAVORITES_KEY || event.key === null) setFavorites(read() ?? [])
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const isFavorite = (location: Location) => favorites.some(saved => samePlace(saved, location))

  function toggle(location: Location) {
    // Start from what is stored now, so another tab's change is kept.
    // Known limit: no lock, so two tabs toggling within the same millisecond could lose one. Reuse the history's Web Lock if that matters.
    const current = warning ? favorites : read() ?? favorites
    const next = isFavorite(location) ? current.filter(saved => !samePlace(saved, location)) : [...current, location]
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
      setWarning('')
    } catch { setWarning(unavailable) }
    setFavorites(next)
  }

  return { favorites, warning, isFavorite, toggle }
}
