import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { johor, locationPayload } from '../test/weatherFixtures'
import { RequestCancelled } from './errors'
import { findHere } from './here'

type Answer = { coords: { latitude: number; longitude: number } } | { code: number } | 'silence'
const fetcher = vi.fn<typeof fetch>()
const answer = (result?: Answer) => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: result && {
  getCurrentPosition: (success: (value: unknown) => void, failure: (value: unknown) => void) => {
    if (result === 'silence') return
    if ('coords' in result) success(result)
    else failure({ ...result, PERMISSION_DENIED: 1 })
  },
} })
const sent = () => fetcher.mock.calls.map(([url]) => Object.fromEntries(new URL(String(url), 'http://localhost').searchParams))
const signal = () => new AbortController().signal

beforeEach(() => { vi.stubGlobal('fetch', fetcher.mockReset().mockImplementation(async () => Response.json([locationPayload(johor)]))) })
afterEach(() => { vi.unstubAllGlobals(); answer() })

describe('finding the visitor', () => {
  it('names the city from the device position, sending it only to about one kilometre', async () => {
    answer({ coords: { latitude: 1.492671, longitude: 103.741359 } })
    await expect(findHere(signal())).resolves.toEqual(johor)
    expect(sent()).toEqual([{ place: '', lat: '1.49', lon: '103.74' }])
  })
  it.each([['no geolocation support', undefined], ['position unavailable', { code: 2 }], ['timeout', { code: 3 }]])('falls back to the IP address: %s', async (_name, result) => {
    answer(result)
    await expect(findHere(signal())).resolves.toEqual(johor)
    expect(sent()).toEqual([{ place: '' }])
  })
  it('respects a refusal instead of guessing from the IP address', async () => {
    answer({ code: 1 })
    await expect(findHere(signal())).rejects.toThrow('Location access is blocked')
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('explains an address or an ocean without a city', async () => {
    answer()
    fetcher.mockImplementation(async () => Response.json({}, { status: 400 }))
    await expect(findHere(signal())).rejects.toThrow('could not be found')
    answer({ coords: { latitude: 0, longitude: -30 } })
    fetcher.mockImplementation(async () => Response.json([]))
    await expect(findHere(signal())).rejects.toThrow('could not be found')
  })
  it('can be cancelled while the permission prompt is still open', async () => {
    answer('silence')
    const controller = new AbortController()
    const pending = findHere(controller.signal)
    controller.abort()
    await expect(pending).rejects.toBeInstanceOf(RequestCancelled)
    expect(fetcher).not.toHaveBeenCalled()
  })
})
