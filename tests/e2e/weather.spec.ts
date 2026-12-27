import { expect, test } from '@playwright/test'
import { deferred, fullWeather, johor, locationPayload, singapore } from '../../src/test/weatherFixtures'

test('renders every field of a real response on the studio screen', async ({ page }) => {
  const requests: URL[] = []
  await page.route('**/api/openweather*', async route => {
    const url = new URL(route.request().url())
    requests.push(url)
    await route.fulfill({ json: url.searchParams.has('q') ? [locationPayload(johor)] : fullWeather() })
  })
  await page.goto('/')
  await page.getByRole('textbox').fill('Johor, Malaysia')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const card = page.getByRole('region', { name: 'Current weather' })
  await expect(card.getByRole('heading', { name: 'Johor Bahru, MY' })).toBeVisible()
  await expect(card.getByText('29°C', { exact: true })).toBeVisible()
  for (const [label, value] of [['Feels like', '32°'], ['Humidity', '82%'], ['Wind', '4 m/s'], ['Rain chance', '0%']] as const) {
    await expect(card.locator('dl > div').filter({ hasText: label }).locator('dd')).toHaveText(value)
  }
  const observed = card.getByText(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2} (am|pm)$/)
  await expect(observed).toBeVisible()
  await expect(observed).toHaveAccessibleDescription(/UTC\+08:00/)
  await expect(card.getByRole('list', { name: 'Forecast' }).getByRole('button')).toHaveCount(5)
  await expect(page.getByRole('status')).not.toContainText('unavailable')
  // One request for the place and one for all its weather.
  expect(requests).toHaveLength(2)
  expect(requests[0]?.searchParams.get('q')).toBe('Johor,MY')
  expect(requests[1]?.searchParams.get('lat')).toBe(String(johor.latitude))
})

test('chooses a non-first match by keyboard, invalidates edits, and locks duplicate clicks', async ({ page }) => {
  let weatherRequests = 0
  const release = deferred<void>()
  await page.route('**/api/openweather*', async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.has('q')) await route.fulfill({ json: [locationPayload(johor), locationPayload(singapore)] })
    else {
      weatherRequests++
      expect(url.searchParams.get('lat')).toBe(String(singapore.latitude))
      await release.promise
      await route.fulfill({ json: fullWeather() }).catch(() => {})
    }
  })
  await page.goto('/')
  const input = page.getByRole('textbox')
  await input.fill('City')
  await input.press('Enter')
  const choice = page.getByRole('button', { name: /Singapore, SG/ })
  await expect(choice).toBeVisible()
  expect(weatherRequests).toBe(0)
  await expect(input).not.toHaveAttribute('readonly')
  await input.fill('Other city')
  await expect(choice).toHaveCount(0)
  expect(weatherRequests).toBe(0)
  await input.press('Enter')
  await expect(choice).toBeVisible()
  await choice.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Reset' })).toBeFocused()
  await expect(page.getByRole('status')).toContainText('Fetching weather for Singapore, SG')
  await expect.poll(() => weatherRequests).toBe(1)
  await page.getByRole('button', { name: 'Searching...' }).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
  expect(weatherRequests).toBe(1)
  release.resolve()
  await expect(page.getByRole('region', { name: 'Current weather' }).getByText('Singapore, SG', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Search History' }).getByRole('listitem')).toHaveCount(1)
})

test('Reset cancels geocoding and weather, preserves newer loading, and supports reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let geoRequests = 0
  let weatherRequests = 0
  const geoRelease = deferred<void>()
  const weatherRelease = deferred<void>()
  await page.route('**/api/openweather*', async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.has('q')) {
      geoRequests++
      if (geoRequests === 1) await geoRelease.promise
      await route.fulfill({ json: [locationPayload(johor)] }).catch(() => {})
    } else {
      weatherRequests++
      if (weatherRequests === 1) await weatherRelease.promise
      await route.fulfill({ json: fullWeather() }).catch(() => {})
    }
  })
  await page.goto('/')
  const input = page.getByRole('textbox')
  const clear = page.getByRole('button', { name: 'Reset' })
  await input.fill('Johor')
  await input.press('Enter')
  await expect.poll(() => geoRequests).toBe(1)
  await expect(input).toHaveAttribute('readonly')
  await expect(input).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Searching...' })).toBeDisabled()
  await expect(page.getByRole('status').filter({ hasText: 'Use Reset to cancel.' })).toBeVisible()
  expect(await page.locator('.animate-spin').evaluate(el => getComputedStyle(el).animationName)).toBe('none')
  await clear.click()
  await expect(input).toBeFocused()
  await input.fill('Johor, MY')
  await input.press('Enter')
  await expect.poll(() => weatherRequests).toBe(1)
  geoRelease.resolve()
  await expect(page.getByRole('status')).toContainText('Fetching weather')
  await clear.click()
  await input.fill('Johor, Malaysia')
  await input.press('Enter')
  await expect(page.getByRole('region', { name: 'Current weather' })).toHaveAttribute('data-phase', 'success')
  weatherRelease.resolve()
  await expect(page.getByRole('status')).toContainText('Weather loaded for Johor Bahru, MY.')
  expect(weatherRequests).toBe(2)
  await expect(page.getByRole('region', { name: 'Search History' }).getByRole('listitem')).toHaveCount(1)
  await clear.click()
  await expect(page.getByRole('status')).toBeEmpty()
  await expect(page.getByText('Search a city')).toBeVisible()
})

test('reports provider errors, no match/mismatch, malformed data, and degraded fields honestly', async ({ page }) => {
  let mode = 'full'
  let weatherRequests = 0
  await page.route('**/api/openweather*', async route => {
    const geo = new URL(route.request().url()).searchParams.has('q')
    if (geo) {
      if (/^http/.test(mode)) return route.fulfill({ status: Number(mode.slice(4)), json: {} })
      if (mode === 'network') return route.abort('failed')
      if (mode === 'empty') return route.fulfill({ json: [] })
      if (mode === 'mismatch') return route.fulfill({ json: [locationPayload(singapore)] })
      if (mode === 'json') return route.fulfill({ body: '{broken', contentType: 'application/json' })
      return route.fulfill({ json: [locationPayload(johor)] })
    }
    weatherRequests++
    const payload = mode === 'core' ? {} : mode === 'partial'
      ? { main: { temp: 0 }, weather: [{ main: 'Clouds' }], dt: 0 } : fullWeather()
    await route.fulfill({ json: payload })
  })
  await page.goto('/')
  const input = page.getByRole('textbox')
  await input.fill('Johor, MY')
  await input.press('Enter')
  await expect(page.getByRole('region', { name: 'Current weather' })).toHaveAttribute('data-phase', 'success')
  for (const [scenario, expected] of [['http502', 'temporarily unavailable'], ['http404', 'No weather'],
    ['http429', 'limit reached'], ['http503', 'temporarily unavailable'], ['network', 'Check your connection'],
    ['empty', 'No matching location'], ['mismatch', 'requested country'], ['json', 'invalid data'], ['core', 'invalid data']]) {
    mode = scenario!
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(page.getByRole('status')).toContainText(expected!)
    await expect(page.getByText('No signal')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Search History' }).getByRole('listitem')).toHaveCount(1)
    await expect(input).toHaveValue('Johor, MY')
    await expect(input).not.toHaveAttribute('readonly')
  }
  expect(weatherRequests).toBe(2)
  mode = 'partial'
  await input.press('Enter')
  await expect(page.getByRole('region', { name: 'Current weather' })).toHaveAttribute('data-phase', 'success')
  await expect(page.getByRole('status')).toContainText('Some weather details are unavailable.')
  await expect(page.getByText('0°C', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Search History' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('N/A', { exact: true })).toHaveCount(6)
  await expect(page.getByRole('region', { name: 'Current weather' }).getByText(/^01-01-1970.*UTC/).first()).toBeVisible()
})

test('timeout releases read-only controls and permits a fresh search', async ({ page }) => {
  await page.clock.install()
  const release = deferred<void>()
  let requests = 0
  await page.route('**/api/openweather*', async route => {
    requests++
    if (requests === 1) {
      await release.promise
      await route.fulfill({ json: [] }).catch(() => {})
    } else await route.fulfill({ json: new URL(route.request().url()).searchParams.has('q') ? [locationPayload(johor)] : fullWeather() })
  })
  await page.goto('/')
  const input = page.getByRole('textbox')
  await input.fill('Johor')
  await input.press('Enter')
  await expect.poll(() => requests).toBe(1)
  await page.clock.fastForward(15_001)
  await expect(page.getByRole('status')).toContainText('timed out')
  await expect(page.getByRole('region', { name: 'Search History' }).getByRole('listitem')).toHaveCount(0)
  await expect(input).not.toHaveAttribute('readonly')
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled()
  release.resolve()
  await input.press('Enter')
  await expect(page.getByRole('region', { name: 'Current weather' })).toHaveAttribute('data-phase', 'success')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(input).toBeFocused()
  await expect(page.getByRole('status')).toBeEmpty()
})

test('retains the UTC fallback notice while editing and removes it on replacement or Reset', async ({ page }) => {
  let requests = 0
  let weatherRequests = 0
  const nextLocations = deferred<void>()
  await page.route('**/api/openweather*', async route => {
    requests++
    if (new URL(route.request().url()).searchParams.has('q')) {
      if (requests === 3) await nextLocations.promise
      const location = requests === 3 ? singapore : johor
      await route.fulfill({ json: [locationPayload(location)] })
    } else {
      weatherRequests++
      await route.fulfill({ json: { ...fullWeather(), timezone: weatherRequests === 2 ? fullWeather().timezone : null } })
    }
  })
  await page.goto('/')
  const input = page.getByRole('textbox')
  const status = page.getByRole('status')
  const card = page.getByRole('region', { name: 'Current weather' })
  const notice = page.getByText(/Some weather details are unavailable/)
  await input.fill('Johor, MY')
  await input.press('Enter')
  await expect(card).toBeVisible()
  await expect(card.getByText(/\(UTC\)/).first()).toBeVisible()
  for (const value of ['Singapore', 'Singapore, SG', '']) {
    await input.fill(value)
    await expect(notice).toHaveCount(1)
    await expect(status).toContainText('Weather loaded for Johor Bahru, MY.')
    await expect(card.getByText('Johor Bahru, MY')).toBeVisible()
  }
  expect(requests).toBe(2)
  await input.fill('Singapore, SG')
  await input.press('Enter')
  await expect(status).toHaveText('Finding locations... Use Reset to cancel.')
  await expect(card.getByText('Tuning in...')).toBeVisible()
  await expect(notice).toHaveCount(0)
  nextLocations.resolve()
  await expect(card.getByText('Singapore, SG')).toBeVisible()
  await expect(status).toHaveText('Weather loaded for Singapore, SG.')
  await expect(notice).toHaveCount(0)
  await input.fill('Johor, MY')
  await input.press('Enter')
  await expect(notice).toHaveCount(1)
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByText('Search a city')).toBeVisible()
  await expect(status).toBeEmpty()
  await expect(input).toBeFocused()
})
