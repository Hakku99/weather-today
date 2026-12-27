import { finite, record } from './json'
import { samePlace, validLocation } from './weatherData'
import type { Location } from '../types/weather'
import type { Language } from '../i18n'

export type HistoryEvent = { id: string; location: Location; completedAt: string }
export type HistoryState = { records: HistoryEvent[]; warning: string }
export type HistoryMutation = { type: 'append'; event: HistoryEvent } | { type: 'remove'; id: string }
export const HISTORY_KEY = 'weather-today.history'
export const HISTORY_UNAVAILABLE = 'History storage is unavailable. Changes are kept only for this session and may be lost on refresh.'
export const HISTORY_SAVING = 'Saving history changes. Keep this page open until saving finishes.'
const damaged = 'Some saved history could not be restored. Weather search is still available.'

/** Reads a saved location, or returns null when it was damaged. */
export function parseSavedLocation(value: unknown): Location | null {
  const source = record(value)
  const optional = (text: unknown) => text === undefined || (typeof text === 'string' && Boolean(text.trim()))
  if (typeof source.city !== 'string' || typeof source.countryCode !== 'string'
    || !finite(source.latitude) || !finite(source.longitude) || !optional(source.cityZh) || !optional(source.state)) return null
  const location: Location = {
    city: source.city.trim(), countryCode: source.countryCode,
    latitude: source.latitude, longitude: source.longitude,
    ...(typeof source.cityZh === 'string' ? { cityZh: source.cityZh.trim() } : {}),
    ...(typeof source.state === 'string' ? { state: source.state.trim() } : {}),
  }
  return validLocation(location) ? location : null
}

function parseEvent(value: unknown): HistoryEvent | null {
  const data = record(value)
  if (typeof data.id !== 'string' || !data.id.trim() || typeof data.completedAt !== 'string') return null
  const date = new Date(data.completedAt)
  if (!finite(date.getTime()) || date.toISOString() !== data.completedAt) return null
  const location = parseSavedLocation(data.location)
  return location && { id: data.id, location, completedAt: data.completedAt }
}

export function decodeHistory(raw: string | null): HistoryState {
  if (raw === null) return { records: [], warning: '' }
  try {
    const data = record(JSON.parse(raw))
    if (data.version !== 1 || !Array.isArray(data.records)) return { records: [], warning: damaged }
    const records: HistoryEvent[] = []
    const ids = new Set<string>()
    let rejected = false
    for (const value of data.records) {
      const event = parseEvent(value)
      if (!event || ids.has(event.id)) { rejected = true; continue }
      ids.add(event.id)
      // Records are newest first, so an earlier visit to the same place is simply outdated.
      if (!records.some(({ location }) => samePlace(location, event.location))) records.push(event)
    }
    // The saved array owns event order; wall-clock changes must not reorder it.
    return { records, warning: rejected ? damaged : '' }
  } catch { return { records: [], warning: damaged } }
}

export function loadHistory(): HistoryState & { readFailed: boolean } {
  try { return { ...decodeHistory(window.localStorage.getItem(HISTORY_KEY)), readFailed: false } }
  catch { return { records: [], warning: HISTORY_UNAVAILABLE, readFailed: true } }
}

export function saveHistory(records: HistoryEvent[]): string {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify({ version: 1, records }))
    return ''
  } catch { return HISTORY_UNAVAILABLE }
}

// Firefox and WebKit can grant the next tab's lock before this tab's localStorage write reaches it,
// losing an update. Holding the lock for one more task closes that gap in cross-tab stress tests.
// The spec does not guarantee this; move history to IndexedDB transactions if updates are ever lost.
export function writeSettled(): Promise<void> {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => { port1.close(); resolve() }
    port2.postMessage(null)
  })
}

export function applyHistoryMutations(records: HistoryEvent[], mutations: HistoryMutation[]): HistoryEvent[] {
  return mutations.reduce((current, mutation) => {
    if (mutation.type === 'remove') return current.filter(event => event.id !== mutation.id)
    // A retried append must not duplicate or move an event already saved.
    if (current.some(event => event.id === mutation.event.id)) return current
    // Each place keeps only its latest visit.
    return [mutation.event, ...current.filter(({ location }) => !samePlace(location, mutation.event.location))]
  }, records)
}

export function formatHistoryTime(completedAt: string, language: Language = 'en'): string {
  const date = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' } as const
  const format = language === 'zh' ? new Intl.DateTimeFormat('zh-CN', { ...date, hour12: false })
    : new Intl.DateTimeFormat('en-GB', { ...date, hour12: true, timeZoneName: 'short' })
  return format.format(new Date(completedAt))
}
