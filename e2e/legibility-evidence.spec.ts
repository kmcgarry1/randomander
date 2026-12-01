import { expect, test } from '@playwright/test'
import { installMockedUpstream } from './fixtures/upstream'

test('legibility themes and enlarged text', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  await installMockedUpstream(page, [])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const theme of ['light', 'dark']) {
    await page.goto('/')
    await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme)
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.documentElement.style.fontSize = '20px')
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: testInfo.outputPath(`${theme}-${width}.png`), fullPage: true })
    }
  }
})
