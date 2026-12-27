import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { createWeatherService, type WeatherService } from './services/weather'
import { parseWeather } from './helpers/weatherData'
import { WeatherError } from './services/errors'
import { deferred, fullWeather, johor, locationPayload, singapore } from './test/weatherFixtures'
import type { Location, Weather } from './types/weather'

const fixtureService = () => createWeatherService({ fetcher: vi.fn<typeof fetch>()
  .mockResolvedValueOnce(new Response(JSON.stringify([locationPayload(johor)])))
  .mockResolvedValueOnce(new Response(JSON.stringify(fullWeather()))) })

describe('weather search UI', () => {
  it('starts without requesting a default location', () => {
    const service: WeatherService = { findLocations: vi.fn(), getWeather: vi.fn() }
    render(<App service={service} />)
    expect(screen.getByRole('heading', { name: "Today's Weather" })).toBeVisible()
    expect(screen.getByText('Search a city')).toBeVisible()
    expect(service.findLocations).not.toHaveBeenCalled()
  })
  it.each(['Johor', 'Johor, Malaysia', 'Johor, MY'])('loads all required fields for %s by Enter', async (value) => {
    const user = userEvent.setup()
    render(<App service={fixtureService()} />)
    const input = screen.getByRole('textbox', { name: 'City, Country' })
    expect(input).toHaveAttribute('placeholder', 'Enter a city, e.g. Johor, MY')
    await user.type(input, `${value}{Enter}`)
    await screen.findByText(/^Weather loaded for /)
    const card = within(screen.getByRole('region', { name: 'Current weather' }))
    for (const field of ['Johor Bahru, MY', '29°', '30°', '26°', 'Clouds', '82%', '32°', '4 m/s', '0%', 'Sunrise', '7:00 am', 'Sunset', '7:00 pm']) expect(card.getAllByText(field)[0]).toBeVisible()
    expect(card.getByText(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2} (am|pm)$/)).toHaveAccessibleDescription(/UTC\+08:00/)
    expect(screen.getByRole('status')).toHaveTextContent('Weather loaded for Johor Bahru, MY.')
    expect(screen.getByRole('status')).not.toHaveTextContent('unavailable')
    expect(input).toHaveValue(value)
  })
  it('validates before fetching and clears stale errors on correction', async () => {
    const user = userEvent.setup()
    const service: WeatherService = { findLocations: vi.fn(), getWeather: vi.fn() }
    render(<App service={service} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'Johor,{Enter}')
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription(/Enter a country after the comma/)
    expect(service.findLocations).not.toHaveBeenCalled()
    await user.type(input, ' MY')
    expect(input).not.toBeInvalid()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
  it('keeps input selectable/read-only while loading; Reset aborts and focuses input', async () => {
    const user = userEvent.setup()
    const pending = deferred<Location[]>()
    let signal: AbortSignal | undefined
    const service: WeatherService = { findLocations: vi.fn((_query, received) => { signal = received; return pending.promise }), getWeather: vi.fn() }
    render(<App service={service} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'Johor{Enter}')
    expect(input).toHaveAttribute('readonly')
    expect(input).not.toBeDisabled()
    expect(input).toHaveAccessibleDescription(/Use Reset to cancel/)
    expect(screen.getByRole('button', { name: 'Searching...' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Finding locations...')
    await user.type(input, 'ignored')
    expect(input).toHaveValue('Johor')
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(signal?.aborted).toBe(true)
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    await act(async () => pending.resolve([johor]))
    expect(service.getWeather).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
  it('uses an explicitly selected non-first location and focuses stable Reset', async () => {
    const user = userEvent.setup()
    const pending = deferred<Weather>()
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor, singapore]), getWeather: vi.fn(() => pending.promise) }
    render(<App service={service} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'City{Enter}')
    const choice = await screen.findByRole('button', { name: /Singapore, SG/ })
    expect(input).not.toHaveAttribute('readonly')
    expect(service.getWeather).not.toHaveBeenCalled()
    await user.click(choice)
    expect(service.getWeather).toHaveBeenCalledTimes(1)
    expect(service.getWeather).toHaveBeenCalledWith(singapore, expect.any(AbortSignal))
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveFocus()
    expect(screen.queryByRole('heading', { name: 'Choose a location' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Fetching weather for Singapore, SG...')
    await act(async () => pending.resolve(parseWeather(fullWeather(), singapore)))
    expect(within(screen.getByRole('region', { name: 'Current weather' })).getByText('Singapore, SG')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByText('Search a city')).toBeVisible()
  })
  it('invalidates candidates on input edit without fetching', async () => {
    const user = userEvent.setup()
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor, singapore]), getWeather: vi.fn() }
    render(<App service={service} />)
    await user.type(screen.getByRole('textbox'), 'City{Enter}')
    await screen.findByRole('heading', { name: 'Choose a location' })
    await user.type(screen.getByRole('textbox'), ' new')
    expect(screen.queryByRole('heading', { name: 'Choose a location' })).not.toBeInTheDocument()
    expect(service.findLocations).toHaveBeenCalledTimes(1)
    expect(service.getWeather).not.toHaveBeenCalled()
  })
  it('shows each auxiliary fallback and one partial-data notice', async () => {
    const user = userEvent.setup()
    const weather = parseWeather({ main: { temp: 0 }, weather: [{ main: 'Clouds' }] }, johor)
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor]), getWeather: vi.fn().mockResolvedValue(weather) }
    render(<App service={service} />)
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    await screen.findByText(/^Weather loaded for /)
    expect(screen.getByText('0°')).toBeVisible()
    // High, low, feels like, humidity, wind and rain chance.
    expect(screen.getAllByText('N/A')).toHaveLength(6)
    expect(screen.getByText('Observation time unavailable')).toBeVisible()
    expect(screen.getAllByText(/Some weather details are unavailable/)).toHaveLength(1)
  })
  it.each([false, true])('retains result feedback through edits and clears it with Reset (partial=%s)', async (partial) => {
    const user = userEvent.setup()
    const payload = { ...fullWeather(), timezone: partial ? undefined : fullWeather().timezone }
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor]),
      getWeather: vi.fn().mockResolvedValue(parseWeather(payload, johor)) }
    render(<App service={service} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'Johor{Enter}')
    await screen.findByText(/^Weather loaded for /)
    const feedback = screen.getByRole('status').textContent
    for (const value of ['Singapore', 'Singapore, SG', '']) {
      await user.clear(input)
      if (value) await user.type(input, value)
      expect(screen.getByRole('status').textContent).toBe(feedback)
      expect(within(screen.getByRole('region', { name: 'Current weather' })).getByText('Johor Bahru, MY')).toBeVisible()
      expect(screen.queryAllByText(/Some weather details are unavailable/)).toHaveLength(partial ? 1 : 0)
    }
    expect(service.findLocations).toHaveBeenCalledTimes(1)
    expect(service.getWeather).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByText('Search a city')).toBeVisible()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(input).toHaveFocus()
  })
  it('replaces retained partial feedback with progress and a complete new result', async () => {
    const user = userEvent.setup()
    const nextLocations = deferred<Location[]>()
    const service: WeatherService = {
      findLocations: vi.fn().mockResolvedValueOnce([johor]).mockReturnValueOnce(nextLocations.promise),
      getWeather: vi.fn().mockResolvedValueOnce(parseWeather({ ...fullWeather(), timezone: undefined }, johor))
        .mockResolvedValueOnce(parseWeather(fullWeather(), singapore)),
    }
    render(<App service={service} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'Johor{Enter}')
    await screen.findByText(/^Weather loaded for /)
    await user.clear(input)
    await user.type(input, 'Singapore')
    expect(screen.getByRole('status')).toHaveTextContent('Some weather details are unavailable.')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByRole('status')).toHaveTextContent('Finding locations...')
    expect(screen.getByText('Tuning in...')).toBeVisible()
    expect(screen.queryByText(/Some weather details are unavailable/)).not.toBeInTheDocument()
    await act(async () => nextLocations.resolve([singapore]))
    await screen.findByText(/^Weather loaded for /)
    expect(within(screen.getByRole('region', { name: 'Current weather' })).getByText('Singapore, SG')).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('Weather loaded for Singapore, SG.')
    expect(screen.queryByText(/Some weather details are unavailable/)).not.toBeInTheDocument()
  })
  it('removes stale weather on failure, retains input, and releases controls', async () => {
    const user = userEvent.setup()
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor]), getWeather: vi.fn()
      .mockResolvedValueOnce(parseWeather(fullWeather(), johor)).mockRejectedValueOnce(new WeatherError('Weather request failed.')) }
    render(<App service={service} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'Johor{Enter}')
    await screen.findByText(/^Weather loaded for /)
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Weather request failed.'))
    expect(screen.getByText('No signal')).toBeVisible()
    expect(input).toHaveValue('Johor')
    expect(input).not.toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled()
    await user.type(input, ' new')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(service.getWeather).toHaveBeenCalledTimes(2)
  })
  it('Reset during response processing prevents a late commit and preserves replacement success', async () => {
    const user = userEvent.setup()
    const body = deferred<unknown>()
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([locationPayload(johor)])))
      .mockResolvedValueOnce({ ok: true, json: () => body.promise } as Response)
      .mockResolvedValueOnce(new Response(JSON.stringify([locationPayload(singapore)])))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...fullWeather(), main: { ...fullWeather().main, temp: 15 } })))
    render(<App service={createWeatherService({ fetcher })} />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'Johor{Enter}')
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(fetcher.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)
    await user.type(input, 'Singapore{Enter}')
    await screen.findByText(/^Weather loaded for /)
    expect(within(screen.getByRole('region', { name: 'Current weather' })).getByText('Singapore, SG')).toBeVisible()
    await act(async () => body.resolve(fullWeather()))
    const history = within(screen.getByRole('region', { name: 'Search History' }))
    expect(history.getAllByRole('listitem')).toHaveLength(1)
    expect(history.getByText('Singapore, SG')).toBeVisible()
    expect(screen.getByText('15°')).toBeVisible()
    expect(screen.queryByText('29°C')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Weather loaded for Singapore, SG.')
  })
  it('switches between the overview and the hours of the picked day', async () => {
    const user = userEvent.setup()
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor]),
      getWeather: vi.fn().mockResolvedValueOnce(parseWeather(fullWeather(), johor)).mockResolvedValueOnce(parseWeather({ ...fullWeather(), forecast: null }, johor)) }
    render(<App service={service} />)
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    const open = await screen.findByRole('button', { name: 'Hourly' })
    // The button comes after both sunrise and sunset.
    expect(screen.getByText('Sunset').compareDocumentPosition(open)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await user.click(open)
    const back = screen.getByRole('button', { name: 'Back' })
    expect(back).toHaveFocus()
    expect(screen.getByText('Feels like')).not.toBeVisible()
    const hours = () => within(screen.getByRole('group', { name: 'Hourly forecast' })).getAllByRole('listitem')
    expect(hours()).toHaveLength(12)
    expect(hours()[0]).toHaveTextContent('12:0027°Rain chance 0%')
    expect(within(hours()[0]!).getByRole('img', { name: 'Clouds' })).toBeInTheDocument()
    // The end of today leads on to tomorrow, and the last day has no next one.
    await user.click(screen.getByRole('button', { name: 'Next day' }))
    expect(hours()).toHaveLength(24)
    expect(screen.getByRole('group', { name: 'Hourly forecast' })).toHaveFocus()
    expect(screen.getByRole('button', { name: /^Sun, Rain/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /^Wed, Fog/ }))
    expect(screen.queryByRole('button', { name: 'Next day' })).not.toBeInTheDocument()
    // Tuesday is clear: a moon at midnight, the sun at noon.
    await user.click(within(screen.getByRole('list', { name: 'Forecast' })).getAllByRole('button')[3]!)
    expect(hours()[0]).toHaveTextContent('00:0024°Rain chance 60%')
    const icon = (hour: number) => within(hours()[hour]!).getByRole('img', { name: 'Clear' }).style.backgroundPosition
    expect(icon(0)).not.toBe(icon(12))
    expect(icon(23)).toBe(icon(0))
    await user.click(back)
    expect(screen.getByText('Feels like')).toBeVisible()
    // A new result starts with the overview, and without a forecast there is nothing to switch to.
    await user.click(screen.getByRole('button', { name: 'Hourly' }))
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('Feels like')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Hourly' })).not.toBeInTheDocument()
  })
  it('shows any forecast day, and starts at today again for a new result', async () => {
    const user = userEvent.setup()
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([johor]),
      getWeather: vi.fn(() => Promise.resolve(parseWeather(fullWeather(), johor))) }
    render(<App service={service} />)
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    const days = within(await screen.findByRole('list', { name: 'Forecast' })).getAllByRole('button')
    expect(days.map(day => day.getAttribute('aria-label'))).toEqual([
      'Today, Clouds, High 30°, Low 25°', 'Sun, Rain, High 28°, Low 24°', 'Mon, Thunderstorm, High 27°, Low 23°',
      'Tue, Clear, High 26°, Low 22°', 'Wed, Fog, High 25°, Low 21°',
    ])
    await user.click(days[2]!)
    expect(days[2]).toHaveAttribute('aria-pressed', 'true')
    const card = within(screen.getByRole('region', { name: 'Current weather' }))
    expect(card.getByText('Thunderstorm')).toBeVisible()
    expect(card.getByText('40%')).toBeVisible()
    expect(screen.getByText('Thunder is around. Stay indoors if you can.')).toBeVisible()
    expect(service.getWeather).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(service.getWeather).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('button', { name: /^Today/ })).toHaveAttribute('aria-pressed', 'true')
  })
  it('switches the whole result to Chinese and remembers the choice', async () => {
    const user = userEvent.setup()
    const service: WeatherService = { findLocations: vi.fn().mockResolvedValue([{ ...johor, cityZh: '新山' }]),
      getWeather: vi.fn(location => Promise.resolve(parseWeather(fullWeather(), location))) }
    const view = render(<App service={service} />)
    await user.type(screen.getByRole('textbox'), 'Johor{Enter}')
    await screen.findByText(/^Weather loaded for /)
    await user.click(screen.getByRole('button', { name: '中文' }))
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(screen.getByRole('status')).toHaveTextContent('已载入 新山, 马来西亚 的天气。')
    const card = within(screen.getByRole('region', { name: '当前天气' }))
    expect(card.getByRole('heading', { name: '新山, 马来西亚' })).toBeVisible()
    expect(card.getByText('多云')).toBeVisible()
    expect(screen.getByRole('button', { name: '重新搜索 新山, 马来西亚' })).toBeEnabled()
    expect(service.getWeather).toHaveBeenCalledTimes(1)
    view.unmount()
    render(<App service={service} />)
    expect(screen.getByRole('heading', { name: '今日天气' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(document.documentElement.lang).toBe('en')
  })
})
