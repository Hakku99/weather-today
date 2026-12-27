import { expect, test } from '@playwright/test'

test('loads the React entry without runtime errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page).toHaveTitle("Today's Weather — A Pixel-Art Weather Studio")
  await expect(page.getByRole('heading', { name: "Today's Weather", level: 1 })).toBeVisible()
  expect(errors).toEqual([])
})

test('the footer explains privacy in both languages and credits the forecast licence', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
  const notice = page.getByRole('dialog')
  await expect(notice).toBeHidden()
  await page.getByRole('button', { name: 'Privacy' }).click()
  await expect(notice).toContainText('approximate location of your IP address')
  await notice.getByRole('button', { name: 'Close' }).click()
  await expect(notice).toBeHidden()
  await page.getByRole('button', { name: '中文' }).click()
  await page.getByRole('button', { name: '隐私说明' }).click()
  await expect(notice).toContainText('IP 地址的大致位置')
  await page.keyboard.press('Escape')
  await expect(notice).toBeHidden()
})
