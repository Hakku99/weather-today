import { expect, test, type Page } from '@playwright/test'
import { THEME_KEY } from '../../src/hooks/useTheme'
import { fullWeather, johor, locationPayload } from '../../src/test/weatherFixtures'
import type { Location } from '../../src/types/weather'

const board = (page: Page) => page.getByRole('region', { name: /^(Current weather|当前天气)$/ })

async function mockWeather(page: Page, location: Location = johor, category = 'Clouds') {
  await page.route('**/api/openweather*', route => route.fulfill({ json: new URL(route.request().url()).searchParams.has('q')
    ? [{ ...locationPayload(location), local_names: { zh: location.cityZh } }]
    : { ...fullWeather(), weather: [{ main: category }] } }))
}

/** Headless Chromium and Firefox hide the scrollbar of the hours, so leave room for one. WebKit draws it. */
const showScrollbar = (page: Page) => page.context().browser()!.browserType().name() === 'webkit' ? null
  : page.addStyleTag({ content: '.hours { padding-bottom: 10px; }' })

async function search(page: Page) {
  await page.getByRole('textbox').fill('Johor, MY')
  await page.getByRole('textbox').press('Enter')
  await expect(board(page)).toHaveAttribute('data-phase', 'success')
}

/** Average colour of a studio region, to prove that the canvas really draws. */
const sample = (page: Page, x: number, y: number, width: number, height: number) => page.locator('canvas').evaluate((canvas: HTMLCanvasElement, [x, y, w, h]) => {
  const { data } = canvas.getContext('2d')!.getImageData(x!, y!, w!, h!)
  const sum = [0, 0, 0]
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4]! += data[i]!
  return sum.map(value => value / (data.length / 4))
}, [x, y, width, height])
const brightness = async (page: Page, ...area: [number, number, number, number]) => (await sample(page, ...area)).reduce((a, b) => a + b) / 3

test('keeps all weather data readable at every width, in both languages', async ({ page }) => {
  await mockWeather(page, { ...johor, city: 'Llanfairpwllgwyngyll by the sea', cityZh: '克拉斯诺亚尔斯克边疆区新西伯利亚' }, 'Thunderstorm')
  await page.goto('/')
  await search(page)
  await showScrollbar(page)
  for (const language of ['en', 'zh-CN']) {
    if (language === 'zh-CN') await page.getByRole('button', { name: '中文' }).click()
    await page.evaluate(() => document.fonts.ready)
    for (const view of ['overview', 'hours']) {
      if (view === 'hours') await page.getByRole('button', { name: /^(Hourly|每小时)$/ }).click()
      for (const width of [280, 320, 375, 600, 767, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 })
        const fit = await board(page).evaluate((element) => ({
          // The hours scroll sideways only, and no two texts share a place.
          hoursDown: [...element.querySelectorAll('.hours')].reduce((sum, hours) => sum + hours.scrollHeight - hours.clientHeight, 0),
          overlaps: (() => {
            const boxes = [...element.querySelectorAll('p:not(.sr-only), dt, dd, .hours, button:not(.hours button)')].filter(item => getComputedStyle(item).visibility === 'visible').map(item => {
              const range = document.createRange()
              // The observation time also holds a hidden description.
            range.selectNodeContents(item.querySelector('[title]') ?? item)
              // The width of the text, but the height of the element: the font's own box is taller than a tight line.
              const { top, bottom, left, right } = item.getBoundingClientRect()
              const text = range.getBoundingClientRect()
              return { text: item.textContent, box: item.matches('.hours, button') ? { top, bottom, left, right } : { top, bottom, left: text.left, right: text.right } }
            })
            return boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1
              && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 4).map(b => `${a.text} / ${b.text}`))
          })(),
          page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          across: element.scrollWidth - element.clientWidth,
          down: element.scrollHeight - element.clientHeight,
        }))
        expect(fit, `${language} ${view} at ${width}px`).toEqual({ hoursDown: 0, overlaps: [], page: 0, across: 0, down: 0 })
      }
    }
    await page.getByRole('button', { name: /^(Back|返回)$/ }).click()
  }
})

for (const view of ['overview', 'hours']) test(`keeps the ${view} on the screen clear of the presenter, even when she jumps`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.install({ time: new Date('2026-10-05T04:00:00Z') })
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  if (view === 'hours') await page.getByRole('button', { name: 'Hourly' }).click()
  await page.evaluate(() => document.fonts.ready)
  // From here only the test moves the clock. Otherwise a slow browser misses the whole jump between two looks.
  await page.clock.pauseAt(new Date('2026-10-05T04:00:30Z'))
  // Counts the canvas pixels behind the text that are not the plain screen.
  const covered = () => board(page).evaluate((element) => {
    const canvas = document.querySelector('canvas')!
    const box = canvas.getBoundingClientRect()
    const scale = canvas.width / box.width
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let count = 0
    while (texts.nextNode()) {
      if (texts.currentNode.parentElement!.closest('.sr-only')) continue
      const range = document.createRange()
      range.selectNodeContents(texts.currentNode)
      const { x, y, right, height } = range.getBoundingClientRect()
      // Hours that are scrolled out of view cannot be covered.
      const width = Math.min(right, texts.currentNode.parentElement!.closest('.hours')?.getBoundingClientRect().right ?? right) - x
      if (width <= 0) continue
      const { data } = canvas.getContext('2d')!.getImageData((x - box.x) * scale, (y - box.y) * scale, width * scale, height * scale)
      for (let i = 0; i < data.length; i += 4) {
        const color = [data[i], data[i + 1], data[i + 2]].join()
        if (color !== '232,243,255' && color !== '219,234,252') count++
      }
    }
    return count
  })
  await expect.poll(async () => { await page.clock.fastForward(100); return covered() }).toBe(0)
  // The top of her head, to prove that she really leaves the floor.
  const air = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(410, 105, 1, 1).data[2]!)
  await page.clock.fastForward(4000)
  expect(await air()).toBeGreaterThan(235)
  await page.getByRole('button', { name: 'Say hello to the presenter' }).click()
  let jumped = false
  for (let time = 0; time < 1000; time += 50) {
    await page.clock.fastForward(50)
    if (await air() < 235) jumped = true
    expect(await covered(), `${time}ms into the jump`).toBe(0)
  }
  expect(jumped).toBe(true)
})

test('phones show a close-up, where the presenter jumps on a tap without covering the temperature', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install({ time: new Date('2026-10-05T04:00:00Z') })
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  await page.evaluate(() => document.fonts.ready)
  const canvas = (await page.locator('canvas').boundingBox())!
  const studio = (await page.locator('.studio').boundingBox())!
  // About one CSS pixel for each studio pixel, with the sides of the studio cut off.
  expect(canvas.width / 544).toBeGreaterThan(.95)
  expect(canvas.x).toBeLessThan(studio.x)
  await page.clock.pauseAt(new Date('2026-10-05T04:00:30Z'))
  await page.clock.fastForward(100)
  // The visible part of the screen that holds the symbol and the temperature.
  const headline = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext('2d')!.getImageData(168, 100, 180, 80).data.join())
  const air = async () => (await sample(page, 410, 105, 1, 1))[2]!
  const before = await headline()
  expect(await air()).toBeGreaterThan(235)
  await page.getByRole('button', { name: 'Say hello to the presenter' }).click()
  let jumped = false
  for (let time = 0; time < 1000; time += 50) {
    await page.clock.fastForward(50)
    if (await air() < 235) jumped = true
    expect(await headline() === before, `${time}ms into the jump`).toBe(true)
  }
  expect(jumped).toBe(true)
})

test('the presenter looks puzzled when the mouse is over her, and still jumps on a click', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.install({ time: new Date('2026-10-05T04:00:00Z') })
  await page.goto('/')
  await page.mouse.move(0, 0)
  const pixel = (x: number, y: number) => page.locator('canvas').evaluate((canvas: HTMLCanvasElement, [x, y]) =>
    [...canvas.getContext('2d')!.getImageData(x!, y!, 1, 1).data.slice(0, 3)].join(), [x, y])
  const question = async () => await pixel(481, 118) === '255,214,92'
  await expect.poll(async () => { await page.clock.fastForward(100); return pixel(428, 200) }).not.toBe('0,0,0')
  // Any greeting is over. From here only the test moves the clock, so a slow browser cannot finish the jump early.
  await page.clock.pauseAt(new Date('2026-10-05T04:00:30Z'))
  await page.clock.fastForward(100)
  expect(await question()).toBe(false)
  const presenter = page.getByRole('button', { name: 'Say hello to the presenter' })
  await presenter.hover()
  await page.clock.fastForward(200)
  expect(await question()).toBe(true)
  await presenter.click()
  await page.clock.fastForward(200)
  expect(await question()).toBe(false)
  // Coming back in the middle of a jump does not interrupt it.
  await page.mouse.move(0, 0)
  await presenter.hover()
  await page.clock.fastForward(100)
  expect(await question()).toBe(false)
})

test('without a signal her eyes turn into spirals, also after a jump, until the next search', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.install({ time: new Date('2026-10-05T04:00:00Z') })
  await page.route('**/api/openweather*', route => route.fulfill({ status: 500, json: {} }))
  await page.goto('/')
  // Dark line pixels in the lower half of one eye: a spiral that turns keeps changing them, open eyes do not.
  const eye = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) =>
    [...canvas.getContext('2d')!.getImageData(410, 178, 11, 5).data].map((value, i) => i % 4 || value !== 20 ? '' : i / 4).join(' ').trim())
  const looks = async () => {
    const seen = new Set<string>()
    for (let i = 0; i < 6; i++) { await page.clock.fastForward(100); seen.add(await eye()) }
    return seen.size
  }
  await expect.poll(async () => { await page.clock.fastForward(100); return brightness(page, 0, 0, 544, 312) }).toBeGreaterThan(30)
  // From here only the test moves the clock, which spares slow browsers most of the drawing.
  await page.clock.pauseAt(new Date('2026-10-05T04:00:30Z'))
  expect(await looks()).toBe(1)
  await page.getByRole('textbox').fill('Johor, MY')
  await page.getByRole('textbox').press('Enter')
  await expect(board(page)).toHaveAttribute('data-phase', 'error')
  expect(await looks()).toBeGreaterThan(3)
  await page.getByRole('button', { name: 'Say hello to the presenter' }).click()
  await page.clock.fastForward(3000)
  expect(await looks()).toBeGreaterThan(3)
  await mockWeather(page)
  await page.getByRole('textbox').press('Enter')
  await expect(board(page)).toHaveAttribute('data-phase', 'success')
  await page.clock.fastForward(4000)
  expect(await looks()).toBe(1)
})

test('plays the weather only on request, and waits for a click after a reload', async ({ page }) => {
  // Listens in on whatever the page sends to the speakers.
  await page.addInitScript(() => {
    const heard = window as unknown as { loudness: () => number }
    heard.loudness = () => 0
    if (!window.AudioContext) return
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
      if (to === this.context.destination) {
        const meter = this.context.createAnalyser()
        connect.call(this, meter)
        heard.loudness = () => {
          const wave = new Float32Array(meter.fftSize)
          if (this.context.state === 'running') meter.getFloatTimeDomainData(wave)
          return Math.max(...wave)
        }
      }
      return connect.call(this, to)
    } as typeof AudioNode.prototype.connect
  })
  await mockWeather(page, johor, 'Rain')
  await page.goto('/')
  const loudness = () => page.evaluate(() => (window as unknown as { loudness: () => number }).loudness())
  const button = page.getByRole('button', { name: 'Weather sounds' })
  await search(page)
  expect(await loudness()).toBe(0)
  // WebKit on Windows has no Web Audio, and Firefox plays nothing on a machine without a sound card, such as a CI runner.
  test.skip(!await page.evaluate(async () => {
    if (!window.AudioContext) return false
    const probe = new AudioContext()
    for (let i = 0; i < 20 && !probe.currentTime; i++) await new Promise(done => setTimeout(done, 100))
    const plays = probe.currentTime > 0
    void probe.close()
    return plays
  }), 'This browser cannot play sound here')
  await button.click()
  await expect.poll(loudness).toBeGreaterThan(.01)
  await button.click()
  await expect.poll(loudness).toBe(0)
  await button.click()
  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  expect(await loudness()).toBe(0)
  await search(page)
  await expect.poll(loudness).toBeGreaterThan(.01)
})

test('switching to the hours and back moves nothing else', async ({ page }) => {
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  await showScrollbar(page)
  const places = async () => [await board(page).boundingBox(), await board(page).getByText('Sunrise').boundingBox(),
    await page.getByRole('button', { name: /^(Hourly|Back)$/ }).evaluate(button => [button.parentElement!, button].map(element => { const { top, bottom } = element.getBoundingClientRect(); return [top, bottom] })),
    await page.getByRole('list', { name: 'Forecast' }).boundingBox()]
  for (const width of [280, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const before = await places()
    await page.getByRole('button', { name: 'Hourly' }).click()
    expect(await places(), `${width}px`).toEqual(before)
    await page.getByRole('button', { name: 'Back' }).click()
    expect(await places(), `${width}px`).toEqual(before)
  }
})

test('scrolls through the hours by keyboard and starts over on another day', async ({ page }) => {
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  await page.getByRole('button', { name: 'Hourly' }).click()
  const hours = page.getByRole('group', { name: 'Hourly forecast' })
  await expect(hours.getByText('12:00')).toBeInViewport()
  await expect(hours.getByText('23:00')).not.toBeInViewport()
  await hours.focus()
  await expect.poll(async () => { await page.keyboard.press('ArrowRight'); return hours.evaluate(element => element.scrollLeft) }).toBeGreaterThan(100)
  await page.waitForTimeout(500) // The browser may still be gliding to a stop.
  await page.getByRole('button', { name: /Thunderstorm/ }).click()
  await expect(hours.getByText('00:00')).toBeInViewport()
  expect(await hours.evaluate(element => element.scrollLeft)).toBe(0)
  // The button after the last hour leads to the first hour of the next day.
  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page.getByRole('button', { name: /^Tue, Clear/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(hours).toBeFocused()
  expect(await hours.evaluate(element => element.scrollLeft)).toBe(0)
})

test('Escape leads from the hours back to the overview', async ({ page }) => {
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  const hours = page.getByRole('group', { name: 'Hourly forecast' })
  await page.getByRole('button', { name: 'Hourly' }).click()
  await hours.focus()
  await page.keyboard.press('Escape')
  await expect(hours).toBeHidden()
  await expect(page.getByRole('button', { name: 'Hourly' })).toBeFocused()
  // Also from the search box, which keeps its focus and text.
  await page.getByRole('button', { name: 'Hourly' }).click()
  await page.getByRole('textbox').focus()
  await page.keyboard.press('Escape')
  await expect(hours).toBeHidden()
  await expect(page.getByRole('textbox')).toBeFocused()
  await expect(page.getByRole('textbox')).toHaveValue('Johor, MY')
})

test('lines the favorites up with the studio', async ({ page }) => {
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  await board(page).getByRole('button', { name: /^Favorite / }).click()
  for (const width of [280, 375, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const left = (await page.getByRole('list', { name: 'Favorites' }).getByRole('listitem').boundingBox())!.x
    expect(left, `${width}px`).toBe((await page.locator('.studio').boundingBox())!.x)
  }
})

test('puts the data on the studio screen when it fits and below the studio on phones', async ({ page }) => {
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  const boxes = async () => ({ studio: (await page.locator('canvas').boundingBox())!, data: (await board(page).boundingBox())! })
  await page.setViewportSize({ width: 1440, height: 900 })
  const wide = await boxes()
  expect(wide.data.y).toBeGreaterThan(wide.studio.y)
  expect(wide.data.y + wide.data.height).toBeLessThan(wide.studio.y + wide.studio.height)
  // The whole studio fits in the window.
  expect(wide.studio.y + wide.studio.height).toBeLessThanOrEqual(900)
  await page.setViewportSize({ width: 375, height: 812 })
  const phone = await boxes()
  expect(phone.data.y).toBeGreaterThanOrEqual(Math.floor(phone.studio.y + phone.studio.height))
  for (const button of await page.getByRole('button').all()) {
    if (!await button.isVisible()) continue
    const box = (await button.boundingBox())!
    expect(Math.min(box.width, box.height), await button.innerText()).toBeGreaterThanOrEqual(44)
  }
})

// 04:00 UTC is noon in Johor Bahru, and 16:00 UTC is midnight.
const NOON = new Date('2026-10-05T04:00:00Z')
const MIDNIGHT = new Date('2026-10-05T16:00:00Z')
const SKY: [number, number, number, number] = [24, 60, 60, 30]
const FLOOR: [number, number, number, number] = [0, 270, 40, 40]
const SCREEN: [number, number, number, number] = [380, 74, 40, 20]

test('changes the windows with the weather', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(NOON)
  await mockWeather(page, johor, 'Clear')
  await page.goto('/')
  await search(page)
  await expect(page.getByText('Clear skies. A good day to go outside.')).toBeVisible()
  await expect.poll(async () => { const [r, , b] = await sample(page, ...SKY); return b! - r! }).toBeGreaterThan(60)
  const sunny = await brightness(page, ...SKY)
  // Monday is stormy in the forecast fixture.
  await page.getByRole('button', { name: /Thunderstorm/ }).click()
  await expect(page.getByText('Thunder is around. Stay indoors if you can.')).toBeVisible()
  await expect.poll(() => brightness(page, ...SKY)).toBeLessThan(sunny - 40)
})

test('the theme button colours the page and screen, never the time of day', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(NOON)
  await mockWeather(page, johor, 'Clear')
  await page.goto('/')
  await search(page)
  await expect.poll(() => brightness(page, ...SKY)).toBeGreaterThan(130)
  const [sky, floor, screen] = [await sample(page, ...SKY), await sample(page, ...FLOOR), await brightness(page, ...SCREEN)]
  await page.getByRole('button', { name: 'Toggle dark mode' }).click()
  await expect.poll(() => brightness(page, ...SCREEN)).toBeLessThan(screen - 100)
  expect(await sample(page, ...SKY)).toEqual(sky)
  expect(await sample(page, ...FLOOR)).toEqual(floor)
})

test('the sky follows the time in the city, not the time of the visitor', async ({ browser }) => {
  // Noon for the visitor in Kuala Lumpur is midnight in New York.
  const context = await browser.newContext({ timezoneId: 'Asia/Kuala_Lumpur', reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.clock.setFixedTime(NOON)
  const sys = { sunrise: Date.parse('2026-10-05T10:58:00Z') / 1000, sunset: Date.parse('2026-10-05T22:32:00Z') / 1000 }
  await page.route('**/api/openweather*', route => route.fulfill({ json: new URL(route.request().url()).searchParams.has('q')
    ? [{ name: 'New York', country: 'US', lat: 40.7, lon: -74 }]
    : { ...fullWeather(), weather: [{ main: 'Clear' }], timezone: -14_400, sys } }))
  await page.goto('/')
  await expect.poll(() => brightness(page, ...SKY)).toBeGreaterThan(130)
  await page.getByRole('textbox').fill('New York')
  await page.getByRole('textbox').press('Enter')
  await expect(board(page)).toHaveAttribute('data-phase', 'success')
  await expect.poll(() => brightness(page, ...SKY)).toBeLessThan(100)
  await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'light')
  await context.close()
})

test('night falls while the page stays open', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install({ time: new Date(MIDNIGHT.getTime() - 6 * 3_600_000) }) // 18:00
  await mockWeather(page, johor, 'Clear')
  await page.goto('/')
  await search(page)
  await expect.poll(() => brightness(page, ...SKY)).toBeGreaterThan(130)
  await page.clock.fastForward('02:00:00')
  await expect.poll(async () => { await page.clock.runFor(100); return brightness(page, ...SKY) }).toBeLessThan(100)
})

test('animates by default and holds still when motion is reduced', async ({ page }) => {
  await page.goto('/')
  await expect.poll(() => brightness(page, 0, 0, 544, 312)).toBeGreaterThan(30)
  const frame = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const first = await frame()
  await expect.poll(frame).not.toBe(first)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(300)
  const still = await frame()
  await page.waitForTimeout(700)
  expect(await frame()).toBe(still)
})

test('theme switches preserve data and persist after reload', async ({ page }) => {
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  const id = await page.locator('[data-history-id]').getAttribute('data-history-id')
  for (const theme of ['dark', 'light', 'dark']) {
    await page.getByRole('button', { name: 'Toggle dark mode' }).click()
    await expect(page.getByRole('main')).toHaveAttribute('data-theme', theme)
    await expect(page.getByRole('textbox')).toHaveValue('Johor, MY')
    await expect(page.getByText('29°C', { exact: true })).toBeVisible()
  }
  await page.reload()
  await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: 'Toggle dark mode' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-history-id]')).toHaveAttribute('data-history-id', id!)
})

test('follows the system theme and browser language until the visitor chooses', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark', locale: 'zh-CN' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(page.getByRole('heading', { name: '今日天气' })).toBeVisible()
  await page.getByRole('button', { name: '切换深色模式' }).click()
  await page.getByRole('button', { name: 'English' }).click()
  await page.reload()
  await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('heading', { name: "Today's Weather" })).toBeVisible()
  await context.close()
})

test('does not download the large Chinese font for an English page', async ({ page }) => {
  const fonts: string[] = []
  page.on('request', request => { if (request.resourceType() === 'font') fonts.push(request.url()) })
  await mockWeather(page)
  await page.goto('/')
  await search(page)
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => [...document.fonts].filter(font => font.status === 'loaded').length)).toBeGreaterThan(0)
  // The production build inlines the small Latin font, so it may not be requested at all.
  expect(fonts.filter(url => !url.includes('latin') && !url.startsWith('data:'))).toEqual([])
})

test('theme preference corruption and write denial keep controls usable', async ({ page }) => {
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, 'invalid-theme')
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Denied', 'SecurityError')
      original.call(this, name, value)
    }
  }, { key: THEME_KEY })
  await page.goto('/')
  await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: 'Toggle dark mode' }).click()
  await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('status')).toContainText('Theme preference could not be saved')
})

test('the page backdrop moves by default, holds still when motion is reduced, and never widens the page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  const animations = () => page.evaluate(() => ['::before', '::after']
    .map(part => getComputedStyle(document.querySelector('main')!, part).animationName).filter(name => name !== 'none'))
  for (const [theme, moving] of [['light', ['drift']], ['dark', ['twinkle', 'twinkle']]] as const) {
    if (theme === 'dark') await page.getByRole('button', { name: 'Toggle dark mode' }).click()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    expect(await animations()).toEqual(moving)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await animations()).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  }
})

test('text meets WCAG AA contrast in both themes', async ({ page }) => {
  await page.goto('/')
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', { name: 'Toggle dark mode' }).click()
    const ratios = await page.getByRole('main').evaluate((main) => {
      const style = getComputedStyle(main)
      const luminance = (name: string) => {
        // Let the browser parse the value: the production build shortens some of them.
        const probe = main.appendChild(document.createElement('i'))
        probe.style.color = style.getPropertyValue(name)
        const channels = getComputedStyle(probe).color.match(/\d+/g)!.slice(0, 3).map(Number)
        probe.remove()
        const [r, g, b] = channels.map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
        return .2126 * r! + .7152 * g! + .0722 * b!
      }
      return [['--page-ink', '--page'], ['--page-ink', '--backdrop'], ['--ink', '--panel'], ['--soft', '--panel'], ['--ink', '--chosen'], ['--soft', '--chosen']].map(([text, back]) => {
        const [light, dark] = [luminance(text!), luminance(back!)].sort((a, b) => b - a)
        return { text, back, ratio: (light! + .05) / (dark! + .05) }
      })
    })
    for (const { text, back, ratio } of ratios) expect(ratio, `${theme}: ${text} on ${back}`).toBeGreaterThanOrEqual(4.5)
  }
})
