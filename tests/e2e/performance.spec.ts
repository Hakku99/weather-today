import { expect, test } from '@playwright/test'

// Drawing the static dot by dot took over 13,000 calls a frame and made slower devices stutter.
test('draws the busiest studio screen with few canvas calls', async ({ page }) => {
  await page.addInitScript(() => {
    const context = CanvasRenderingContext2D.prototype
    const { fillRect, putImageData } = context
    const counts = { rects: 0, statics: 0 }
    context.fillRect = function (...box) { counts.rects++; fillRect.apply(this, box) }
    context.putImageData = function (...image: unknown[]) { counts.statics++; Reflect.apply(putImageData, this, image) }
    Object.assign(window, { counts })
  })
  await page.route('**/api/openweather*', () => {}) // Never answers, so the static stays.
  await page.goto('/')
  await page.getByRole('textbox').fill('Johor, Malaysia')
  await page.keyboard.press('Enter')
  const counts = () => page.evaluate(() => ({ ...(window as unknown as { counts: { rects: number; statics: number } }).counts }))
  await expect.poll(async () => (await counts()).statics).toBeGreaterThan(0)
  const before = await counts()
  await expect.poll(async () => (await counts()).statics - before.statics).toBeGreaterThan(4)
  const after = await counts()
  expect((after.rects - before.rects) / (after.statics - before.statics)).toBeLessThan(5000)
})
