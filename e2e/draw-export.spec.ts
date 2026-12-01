import { expect, test } from '@playwright/test'
import { cardResponse, createCard, installMockedUpstream } from './fixtures/upstream'

test('skipping reveal and saving keep the cards in place', async ({ page }) => {
  await installMockedUpstream(page, [cardResponse(createCard('Stable Commander'))])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  const skip = page.getByRole('button', { name: 'Skip reveal' })
  await expect(skip).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share results' })).toHaveCount(0)
  const positions = () => page.locator('.prestige-card').evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top + scrollY))
  const before = await positions()
  await skip.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Share results' })).toBeVisible()
  expect(await positions()).toEqual(before)
  await page.getByRole('button', { name: 'Save pull', exact: true }).click()
  await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('Saved Stable Commander')
  expect(await positions()).toEqual(before)
})

test('exports a completed commander with a preview and keyboard-accessible actions', async ({ page, browserName }, testInfo) => {
  await installMockedUpstream(page, [cardResponse(createCard('Export Commander', { color_identity: ['W', 'U'] }))])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Share results' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  await page.getByRole('button', { name: 'Share results' }).click()
  const preview = page.getByRole('img', { name: 'Preview of your draw results' })
  await expect(preview).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Download' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Copy' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  const downloadEvent = page.waitForEvent('download')
  await page.keyboard.press('Enter')
  const download = await downloadEvent
  expect(download.suggestedFilename()).toMatch(/^randomander-commander-.*\.jpg$/)
  const path = testInfo.outputPath('commander.jpg')
  await download.saveAs(path)
  await testInfo.attach('commander export', { path, contentType: 'image/jpeg' })
  await expect(page.getByRole('status', { name: 'Notifications' })).toHaveText('Download started')
  await expect(page.getByRole('menuitem', { name: 'Download' })).toBeFocused()
  const toast = await page.getByRole('status', { name: 'Notifications' }).boundingBox()
  const menu = await page.getByRole('menu', { name: 'Export results' }).boundingBox()
  const share = await page.getByRole('button', { name: 'Share results' }).boundingBox()
  expect(menu!.y + menu!.height).toBeLessThan(share!.y)
  expect(share!.y + share!.height).toBeLessThan(toast!.y)
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('menuitem', { name: 'Copy' }).click()
    await expect(page.getByRole('status', { name: 'Notifications' })).toContainText('Copied to clipboard')
    const copied = await page.evaluate(async () => {
      const items = await navigator.clipboard.read()
      const png = await items[0]!.getType('image/png')
      return { type: png.type, size: png.size }
    })
    expect(copied.type).toBe('image/png')
    expect(copied.size).toBeGreaterThan(1000)
    await page.getByRole('menuitem', { name: 'Download' }).focus()
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Share results' })).toBeFocused()
})

test('[responsive evidence] captures partner themes and three-card sparks legibly', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  await installMockedUpstream(page, [])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const theme = 'Tokens and unusually long but readable theme information'
  for (const mode of ['partner', 'spark']) {
    const cards = Array.from({ length: mode === 'partner' ? 2 : 3 }, (_, i) => createCard(`Readable ${mode} ${i + 1}`, { color_identity: ['W', 'G'] }))
    await page.evaluate(async ({ cards, mode, theme }) => {
      const storePath = '/src/stores/randomander.ts'
      const themePath = '/src/stores/themeGenerator.ts'
      const { useRandomanderStore } = await import(/* @vite-ignore */ storePath)
      const store = useRandomanderStore()
      store.mode = mode
      store.display.enablePrestigeReveal = false
      store.options.twoChoices = false
      store.cards = cards
      // Exercise the same result key used by the theme composable without an upstream dependency.
      const { useThemeGeneratorStore } = await import(/* @vite-ignore */ themePath)
      const key = JSON.stringify([mode, 'hero', cards.map(card => [card.id, card.color_identity])])
      useThemeGeneratorStore().results[key] = { label: theme, slug: 'tokens', scope: 'global', href: null }
    }, { cards, mode, theme })
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      await expect(page.locator('[data-export-result] .prestige-card')).toHaveCount(cards.length)
      if (mode === 'partner') {
        const badge = page.getByText(`Random theme: ${theme}`, { exact: true })
        await expect(badge).toBeVisible()
        const metrics = await badge.evaluate(el => ({ font: parseFloat(getComputedStyle(el).fontSize), right: el.getBoundingClientRect().right }))
        expect(metrics.font).toBeGreaterThanOrEqual(12)
        expect(metrics.right).toBeLessThanOrEqual(width)
        await expect(page.getByRole('button', { name: 'Generate random theme', exact: true })).toHaveClass(/m3-button--tonal/)
      }
      const shareButton = page.getByRole('button', { name: 'Share results' })
      await expect(shareButton).toBeVisible()
      await shareButton.click()
      await expect(page.getByRole('img', { name: 'Preview of your draw results' })).toBeVisible({ timeout: 15000 })
      const downloadEvent = page.waitForEvent('download')
      await page.getByRole('menuitem', { name: 'Download' }).click()
      const download = await downloadEvent
      const path = testInfo.outputPath(`${mode}-${width}.jpg`)
      await download.saveAs(path)
      await testInfo.attach(`${mode} ${width}`, { path, contentType: 'image/jpeg' })
      await page.keyboard.press('Escape')
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  }
})

test('[responsive evidence] exports every choice at current viewport width', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  await installMockedUpstream(page, [])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const choices = Array.from({ length: 4 }, (_, i) => ({ id: `choice-${i}`, cards: [createCard(`Option ${i + 1}`, { color_identity: ['G'] })] }))
  await page.evaluate(async choices => {
    const path = '/src/stores/randomander.ts'
    const { useRandomanderStore } = await import(/* @vite-ignore */ path)
    const store = useRandomanderStore()
    store.display.enablePrestigeReveal = false
    store.options.twoChoices = true
    store.choices = choices
  }, choices)
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    const cards = page.locator('[data-export-result] article')
    await expect(cards).toHaveCount(4)
    const positions = await cards.evaluateAll(elements => elements.map(el => ({ x: el.getBoundingClientRect().x, y: el.getBoundingClientRect().y })))
    if (width === 1440) expect(positions[0]!.y).toBe(positions[1]!.y)
    else expect(positions[1]!.y).toBeGreaterThan(positions[0]!.y)
    const shareButton = page.getByRole('button', { name: 'Share results' })
    await expect(shareButton).toBeVisible()
    await shareButton.click()
    const preview = page.getByRole('img', { name: 'Preview of your draw results' })
    await expect(preview).toBeVisible({ timeout: 15000 })
    const dimensions = await preview.evaluate(async (img: HTMLImageElement) => { await img.decode(); return { width: img.naturalWidth, height: img.naturalHeight } })
    const result = await page.locator('[data-export-result]').boundingBox()
    expect(dimensions.width).toBe(Math.ceil(result!.width))
    expect(dimensions.height).toBe(Math.ceil(result!.height))
    const floating = await page.locator('[data-floating-actions]').boundingBox()
    expect(floating!.x).toBeGreaterThanOrEqual(0)
    expect(floating!.x + floating!.width).toBeLessThanOrEqual(width)
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: 'Download' }).click()
    const download = await downloadEvent
    const path = testInfo.outputPath(`choices-${width}.jpg`)
    await download.saveAs(path)
    await testInfo.attach(`choices ${width}`, { path, contentType: 'image/jpeg' })
    await page.keyboard.press('Escape')
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})
