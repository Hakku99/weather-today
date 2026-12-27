import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { FAVORITES_KEY } from './hooks/useFavorites'
import { HISTORY_KEY } from './helpers/historyStorage'
import { parseWeather } from './helpers/weatherData'
import type { WeatherService } from './services/weather'
import { fullWeather, johor, singapore } from './test/weatherFixtures'

const service = (): WeatherService => ({ findLocations: vi.fn().mockResolvedValue([johor]),
  getWeather: vi.fn(location => Promise.resolve(parseWeather(fullWeather(), location))) })
const stored = () => JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? 'null') as unknown
const seed = (value: unknown) => localStorage.setItem(FAVORITES_KEY, typeof value === 'string' ? value : JSON.stringify(value))
const board = () => within(screen.getByRole('region', { name: 'Current weather' }))
const past = () => within(screen.getByRole('region', { name: 'Search History' }))
const row = () => within(screen.getByRole('list', { name: 'Favorites' }))
afterEach(() => { vi.restoreAllMocks() })

describe('favorites', () => {
  it('saves a result and shows it with one click on the next visit', async () => {
    const user = userEvent.setup()
    const view = render(<App service={service()} />)
    expect(screen.queryByRole('list', { name: 'Favorites' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    const star = await board().findByRole('button', { name: 'Favorite Johor Bahru, MY' })
    expect(star).toHaveAttribute('aria-pressed', 'false')
    await user.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    expect(stored()).toEqual([johor])
    view.unmount()

    const next = service()
    render(<App service={next} />)
    await user.click(row().getByRole('button', { name: 'Show weather for Johor Bahru, MY' }))
    await screen.findByText(/^Weather loaded for /)
    expect(next.findLocations).not.toHaveBeenCalled()
    expect(next.getWeather).toHaveBeenCalledWith(johor, expect.any(AbortSignal))
    await user.click(board().getByRole('button', { name: 'Favorite Johor Bahru, MY' }))
    expect(stored()).toEqual([])
    expect(screen.queryByRole('list', { name: 'Favorites' })).not.toBeInTheDocument()
  })
  it('removes one place without loading it, and recognizes the same city found another way', async () => {
    seed([johor, singapore])
    const user = userEvent.setup()
    const mock = service()
    vi.mocked(mock.findLocations).mockResolvedValue([{ ...singapore, latitude: singapore.latitude + .03 }])
    render(<App service={mock} />)
    await user.click(row().getByRole('button', { name: 'Remove Johor Bahru, MY from favorites' }))
    expect(stored()).toEqual([singapore])
    expect(mock.getWeather).not.toHaveBeenCalled()
    await user.type(screen.getByRole('textbox'), 'Singapore{Enter}')
    expect(await board().findByRole('button', { name: 'Favorite Singapore, SG' })).toHaveAttribute('aria-pressed', 'true')
  })
  it('follows changes from another tab and keeps them when toggling', async () => {
    const user = userEvent.setup()
    render(<App service={service()} />)
    seed([singapore])
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: FAVORITES_KEY })) })
    expect(row().getByRole('button', { name: 'Show weather for Singapore, SG' })).toBeEnabled()
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    await user.click(await board().findByRole('button', { name: 'Favorite Johor Bahru, MY' }))
    expect(stored()).toEqual([singapore, johor])
  })
  it.each(['{broken', '{}', [null, { city: 'x' }, { ...johor, latitude: 200 }]])('ignores damaged data %#', (value) => {
    seed(value)
    render(<App service={service()} />)
    expect(screen.queryByRole('list', { name: 'Favorites' })).not.toBeInTheDocument()
  })
  it('still works for the session when storage is full, and says so', async () => {
    const user = userEvent.setup()
    render(<App service={service()} />)
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    const star = await board().findByRole('button', { name: 'Favorite Johor Bahru, MY' })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('', 'QuotaExceededError') })
    await user.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Favorites could not be saved.'))
    await user.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'false')
  })
  it('can be saved from the search history, without loading the place again', async () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify({ version: 1, records: [{ id: 'a', location: johor, completedAt: '2026-10-02T04:00:00.000Z' }] }))
    const user = userEvent.setup()
    const mock = service()
    render(<App service={mock} />)
    const star = past().getByRole('button', { name: 'Favorite Johor Bahru, MY' })
    await user.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    expect(stored()).toEqual([johor])
    expect(mock.getWeather).not.toHaveBeenCalled()
    await user.click(row().getByRole('button', { name: 'Show weather for Johor Bahru, MY' }))
    // Both stars show the same state.
    expect(await board().findByRole('button', { name: 'Favorite Johor Bahru, MY' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(past().getByRole('button', { name: 'Favorite Johor Bahru, MY' }))
    expect(board().getByRole('button', { name: 'Favorite Johor Bahru, MY' })).toHaveAttribute('aria-pressed', 'false')
  })
})
