import { expect, test, type Locator } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { installMockedUpstream } from './fixtures/upstream'

const readableControl = async (control: Locator) => {
  await expect(control).toBeVisible()
  const metrics = await control.evaluate(element => {
    const style = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    return { size: parseFloat(style.fontSize), width: box.width, height: box.height, transform: style.textTransform }
  })
  expect.soft(metrics.size).toBeGreaterThanOrEqual(14)
  expect.soft(metrics.width).toBeGreaterThanOrEqual(44)
  expect.soft(metrics.height).toBeGreaterThanOrEqual(44)
  expect.soft(metrics.transform).not.toBe('uppercase')
}

test('readable navigation and configuration controls', async ({ page }) => {
  const upstream = await installMockedUpstream(page, [])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const nav = page.locator('nav').filter({ visible: true })
  await readableControl(nav.getByRole('button', { name: 'Draw', exact: true }))
  await expect(nav.getByRole('button', { name: 'Draw', exact: true })).toHaveAttribute('aria-current', 'page')
  const filters = page.getByRole('button', { name: 'Filters', exact: true }).filter({ visible: true })
  await readableControl(filters)
  await filters.focus()
  await expect(filters).toBeFocused()
  expect(await filters.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none')
  await filters.click()
  const dialog = page.getByRole('dialog')
  await readableControl(dialog.getByRole('button', { name: 'Done', exact: true }))
  await readableControl(dialog.getByRole('button', { name: 'White', exact: true }))
  await expect(dialog.getByRole('heading', { name: 'Color focus' })).toBeVisible()
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])
  expect(upstream.unexpectedExternalRequests).toEqual([])
})


test('collection restore and scrolled panel dismissal', async ({ page }) => {
  const { createCard, cardResponse } = await import('./fixtures/upstream')
  const upstream = await installMockedUpstream(page, [cardResponse(createCard('Readable stored commander'))])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  await page.getByRole('button', { name: 'Save pull', exact: true }).click()
  await page.getByRole('button', { name: 'Saved', exact: true }).filter({ visible: true }).click()
  await page.getByRole('button', { name: 'View pull: Readable stored commander', exact: true }).click()
  await expect(page.locator('[data-result-heading]')).toBeFocused()
  expect(upstream.scryfallRequests).toHaveLength(1)
  await page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }).click()
  await page.getByRole('dialog').evaluate(el => el.scrollTop = el.scrollHeight)
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
})
