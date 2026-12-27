import { expect, test, type Page } from '@playwright/test'
import { fullWeather, johor, locationPayload } from '../../src/test/weatherFixtures'

const mock = async (page: Page) => {
  const requests: URLSearchParams[] = []
  await page.route('**/api/openweather*', route => {
    const query = new URL(route.request().url()).searchParams
    requests.push(query)
    return route.fulfill({ json: query.has('place') || query.has('q') ? [locationPayload(johor)] : fullWeather() })
  })
  return requests
}

test('one click shows the weather at the current position, without sending it exactly', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 1.492671, longitude: 103.741359 })
  const requests = await mock(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByRole('status')).toContainText('Weather loaded for Johor Bahru, MY.')
  await expect(page.getByRole('textbox')).toHaveValue('Johor Bahru, MY')
  expect(requests).toHaveLength(2)
  expect([requests[0]!.get('lat'), requests[0]!.get('lon')]).toEqual(['1.49', '103.74'])
  // The city is saved, not where the visitor stood.
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('1.492671')
})

test('favorites survive a reload, load with one click, and stay in view with the studio', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await page.getByRole('textbox').fill('Johor, MY')
  await page.getByRole('textbox').press('Enter')
  await page.getByRole('region', { name: 'Search History' }).getByRole('button', { name: 'Favorite Johor Bahru, MY' }).click()
  await expect(page.getByRole('region', { name: 'Current weather' }).getByRole('button', { name: 'Favorite Johor Bahru, MY' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  const favorite = page.getByRole('button', { name: 'Show weather for Johor Bahru, MY' })
  await expect(favorite).toBeInViewport()
  await favorite.click()
  await expect(page.getByRole('region', { name: 'Current weather' })).toHaveAttribute('data-phase', 'success')
  await page.setViewportSize({ width: 1440, height: 900 })
  const studio = (await page.locator('canvas').boundingBox())!
  expect(studio.y + studio.height).toBeLessThanOrEqual(900)
  for (const width of [280, 375, 768]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
  }
  await page.getByRole('button', { name: 'Remove Johor Bahru, MY from favorites' }).click()
  await page.reload()
  await expect(page.getByRole('list', { name: 'Favorites' })).toHaveCount(0)
})
