import { useEffect, useRef, useState } from 'react'
import { parseSearchQuery } from '../helpers/parseSearchQuery'
import { RequestCancelled, WeatherError } from '../services/errors'
import { findHere } from '../services/here'
import type { WeatherService } from '../services/weather'
import type { Location, Weather } from '../types/weather'

type SearchState = {
  phase: 'idle' | 'loading' | 'choosing' | 'success' | 'error'
  /** English phrase; {placeholders} are filled from `values` when it is translated. */
  message: string
  announcement: string
  values: Record<string, string>
  place: Location | null
  invalid: boolean
  weather: Weather | null
  candidates: Location[]
  replayId: string | null
  locating: boolean
}
type Query = { controller: AbortController; busy: boolean; candidates: Location[] }
const initial: SearchState = { phase: 'idle', message: '', announcement: '', values: {}, place: null, invalid: false, weather: null, candidates: [], replayId: null, locating: false }

export function useWeatherSearch(service: WeatherService, onSuccess?: (location: Location) => void) {
  const [input, setInput] = useState('')
  const [state, setState] = useState(initial)
  const active = useRef<Query | null>(null)

  function invalidate() {
    const old = active.current
    active.current = null
    old?.controller.abort()
  }

  useEffect(() => () => {
    const old = active.current
    active.current = null
    old?.controller.abort()
  }, [service])

  function fail(query: Query, error: unknown) {
    if (active.current !== query) return
    active.current = null
    setState(error instanceof RequestCancelled ? initial : {
      ...initial, phase: 'error', message: error instanceof WeatherError ? error.message : 'Unable to complete the search. Please try again.',
    })
  }

  async function fetchWeather(query: Query, location: Location, replayId: string | null = null) {
    if (active.current !== query) return
    query.busy = true
    query.candidates = []
    setState({ ...initial, phase: 'loading', replayId, place: location, message: 'Fetching weather for {place}... Use Reset to cancel.' })
    try {
      const weather = await service.getWeather(location, query.controller.signal)
      if (active.current !== query) return
      active.current = null
      onSuccess?.(weather.location)
      setState({
        ...initial, phase: 'success', weather,
        message: weather.partial ? 'Some weather details are unavailable.' : '',
        place: location, announcement: 'Weather loaded for {place}.',
      })
    } catch (error) { fail(query, error) }
  }

  // Locks synchronously, before React rerenders, to block rapid submissions.
  function begin(): Query | null {
    if (active.current?.busy) return null
    invalidate()
    return active.current = { controller: new AbortController(), busy: true, candidates: [] }
  }

  /** Loads a known place, from the history or the favorites, without searching for it again. */
  function show(location: Location, replayId: string | null = null) {
    const query = begin()
    if (query) void fetchWeather(query, { ...location }, replayId)
  }

  async function locate() {
    const query = begin()
    if (!query) return
    setState({ ...initial, phase: 'loading', locating: true, message: 'Finding your location... Use Reset to cancel.' })
    try {
      const location = await findHere(query.controller.signal)
      if (active.current !== query) return
      setInput(`${location.city}, ${location.countryCode}`)
      await fetchWeather(query, location)
    } catch (error) { fail(query, error) }
  }

  async function search() {
    if (active.current?.busy) return
    invalidate()
    const parsed = parseSearchQuery(input)
    if (!parsed.ok) {
      setState({ ...initial, phase: 'error', invalid: true, message: parsed.error, values: parsed.values ?? {} })
      return
    }
    const query: Query = { controller: new AbortController(), busy: true, candidates: [] }
    active.current = query
    setState({ ...initial, phase: 'loading', message: 'Finding locations... Use Reset to cancel.' })
    try {
      const locations = await service.findLocations(parsed.query, query.controller.signal)
      if (active.current !== query) return
      const only = locations.length === 1 ? locations[0] : undefined
      if (only) await fetchWeather(query, only)
      else {
        query.busy = false
        query.candidates = locations
        setState({ ...initial, phase: 'choosing', candidates: locations, message: 'Choose a location. Select a matching city and country below.' })
      }
    } catch (error) { fail(query, error) }
  }

  function select(location: Location): boolean {
    const query = active.current
    if (!query || query.busy || !query.candidates.includes(location)) return false
    void fetchWeather(query, location)
    return true
  }

  function change(value: string) {
    if (active.current?.busy) return
    setInput(value)
    if (active.current) {
      invalidate()
      setState(initial)
    } else {
      setState((previous) => ({
        ...previous,
        message: previous.phase === 'success' ? previous.message : '',
        invalid: false,
      }))
    }
  }

  function clear() {
    invalidate()
    setInput('')
    setState(initial)
  }

  return { input, state, search, select, show, locate, change, clear, loading: state.phase === 'loading' }
}
