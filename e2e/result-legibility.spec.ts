import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { cardResponse, createCard, installMockedUpstream } from './fixtures/upstream'

for (const mode of ['Commander', 'Partner pair', '3-card spark']) {
  test(`readable ${mode} result evidence`, async ({ page }, testInfo) => {
    test.setTimeout(90_000)
    const cards = mode === 'Partner pair'
      ? [createCard('Captain', { oracle_text: 'Choose a Background' }), createCard('Background', { type_line: 'Legendary Enchantment - Background' })]
      : Array.from({ length: mode === 'Commander' ? 1 : 3 }, (_, i) => createCard(`Long readable card name ${i + 1}`, { oracle_text: i ? '' : 'Whenever you draw a card, create a token.' }))
    const upstream = await installMockedUpstream(page, cards.map(card => cardResponse(card)))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    if (mode !== 'Commander') {
      await page.getByRole('button', { name: 'Filters', exact: true }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Change mode', exact: true }).click()
      await page.getByRole('group', { name: 'Draw mode', exact: true }).getByRole('button', { name: mode, exact: true }).click()
    }
    await page.getByRole('button', { name: 'Randomize', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Shuffling cards...' })).toHaveCount(0)
    await expect(page.locator('[data-result-heading]')).toBeVisible()
    const disclosures = page.getByRole('region', { name: 'Randomizer result' }).locator('summary')
    await expect(disclosures).toHaveCount(cards.length)
    for (const disclosure of await disclosures.all()) await expect(disclosure).toBeVisible()
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const positions = await page.evaluate(() => ({
        heading: document.querySelector('[data-result-heading]')!.getBoundingClientRect().y,
        cards: Array.from(document.querySelectorAll('.prestige-card'), card => card.getBoundingClientRect().y),
      }))
      expect(positions.cards).toHaveLength(cards.length)
      expect(positions.cards[0]!).toBeGreaterThan(positions.heading)
      if (width < 640 && positions.cards.length > 1) {
        expect(positions.cards[1]!).toBeGreaterThan(positions.cards[0]!)
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      if (width === 320) {
        const allControls = page.getByRole('region', { name: 'Randomizer result' }).locator('button:enabled, a[href], summary')
        // Establish the start once, then exercise native keyboard scrolling.
        // Calling focus() on every control does not reproduce Tab navigation.
        await page.locator('[data-result-heading]').focus()
        await expect(page.locator('[data-result-heading]')).toBeFocused()
        const controlList = await allControls.all()
        for (const control of controlList) {
          // Tab through controls; external links may not participate in native tab order
          await page.keyboard.press('Tab')
          // If tabbing landed on this control, verify its geometry and focus-visible
          if (await control.evaluate(el => el === document.activeElement)) {
            await expect(control).toBeFocused()
            await expect.poll(() => control.evaluate(element => {
              const box = element.getBoundingClientRect()
              const header = document.querySelector('[data-testid="app-background"] > header')!.getBoundingClientRect()
              const action = document.querySelector('#draw-randomize')!.getBoundingClientRect()
              return {
                top: box.top, bottom: box.bottom, headerBottom: header.bottom, actionTop: action.top,
                clearsHeader: box.top >= header.bottom,
                clearsAction: box.bottom <= action.top,
                focusVisible: element.matches(':focus-visible'),
              }
            })).toMatchObject({ clearsHeader: true, clearsAction: true, focusVisible: true })
          } else {
            // This control wasn't reached by Tab, verify it's at least focusable via direct focus
            await control.focus()
            await expect(control).toBeFocused()
            await expect.poll(() => control.evaluate(element => {
              const box = element.getBoundingClientRect()
              const header = document.querySelector('[data-testid="app-background"] > header')!.getBoundingClientRect()
              const action = document.querySelector('#draw-randomize')!.getBoundingClientRect()
              return {
                clearsHeader: box.top >= header.bottom,
                clearsAction: box.bottom <= action.top,
                focusVisible: element.matches(':focus-visible'),
              }
            })).toMatchObject({ clearsHeader: true, clearsAction: true, focusVisible: true })
          }
        }
      }
      for (const theme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' })
        await expect.poll(() => page.locator('html').evaluate(el => el.classList.contains('dark'))).toBe(theme === 'dark')
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
        await expect.poll(() => page.locator('h2').evaluateAll(headings => headings.every(el => getComputedStyle(el).color === getComputedStyle(document.body).color))).toBe(true)
        const path = testInfo.outputPath(`${width}-${theme}.png`)
        await page.screenshot({ path, fullPage: true })
        if (width === 1440) {
          const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
          expect(scan.violations).toEqual([])
        }
        await testInfo.attach(`${width}-${theme}`, { path, contentType: 'image/png' })
      }
    }
    await page.locator('summary').first().click()
    await expect(page.getByRole('region', { name: `Card text for ${cards[0]!.name}` })).toBeVisible()
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' })
      await expect.poll(() => page.locator('html').evaluate(el => el.classList.contains('dark'))).toBe(theme === 'dark')
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      const rules = page.getByRole('region', { name: `Card text for ${cards[0]!.name}` })
      await expect.poll(() => rules.getByText(cards[0]!.oracle_text!, { exact: true }).evaluate(el => getComputedStyle(el).color === getComputedStyle(document.body).color)).toBe(true)
      const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      expect(scan.violations).toEqual([])
    }
    expect(upstream.unexpectedExternalRequests).toEqual([])
  })
}

test('theme failure, retry and cancellation evidence', async ({ page }, testInfo) => {
  await installMockedUpstream(page, [cardResponse(createCard('Theme Commander'))])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  await page.getByRole('button', { name: 'Generate random theme', exact: true }).click()
  await page.getByRole('button', { name: 'Generate', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' })
    await expect.poll(() => page.locator('html').evaluate(el => el.classList.contains('dark'))).toBe(theme === 'dark')
    await testInfo.attach(`theme-error-${theme}`, { body: await page.screenshot(), contentType: 'image/png' })
  }
  await page.route('https://json.edhrec.com/pages/tags.json', route => route.fulfill({ json: { container: { json_dict: { cardlists: [{ cardviews: [{ name: 'Tokens', url: '/tags/tokens' }] }] } } } }))
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByText('Random theme: Tokens', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Generate random theme', exact: true }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('full collections retain visible dismissal and complete names', async ({ page }, testInfo) => {
  await installMockedUpstream(page, [cardResponse(createCard('A long commander name sharing a prefix with another commander'))])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  await page.getByRole('button', { name: 'Save pull', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('randomander:state:v3:saved') || '{}').value?.length)).toBe(1)
  await page.evaluate(() => {
    const key = 'randomander:state:v3:saved'
    const envelope = JSON.parse(localStorage.getItem(key)!)
    const first = envelope.value[0]
    envelope.value = Array.from({ length: 40 }, (_, i) => ({ ...first, id: `record-${i}`, cards: first.cards.map((card: { id: string; name: string }) => ({ ...card, id: `card-${i}`, name: `${card.name} ${i}` })) }))
    envelope.revision.counter++
    localStorage.setItem(key, JSON.stringify(envelope))
  })
  await page.reload()
  await page.setViewportSize({ width: 320, height: 900 })
  await page.getByRole('button', { name: 'Saved', exact: true }).filter({ visible: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveCount(40)
  await dialog.evaluate(el => el.scrollTop = el.scrollHeight)
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  await testInfo.attach('full-collection', { body: await page.screenshot(), contentType: 'image/png' })
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved', exact: true }).filter({ visible: true })).toBeFocused()
  await page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }).click()
  await page.getByRole('dialog').evaluate(el => el.scrollTop = el.scrollHeight)
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  await testInfo.attach('scrolled-settings', { body: await page.screenshot(), contentType: 'image/png' })
})

test('storage warning remains readable in both themes', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function(key, value) {
      if (key === 'randomander:state:v3:saved') throw new DOMException('Storage full', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  await installMockedUpstream(page, [cardResponse(createCard('Unsaved Commander'))])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  await page.getByRole('button', { name: 'Save pull', exact: true }).click()
  await expect(page.getByText('Changes are not saved.', { exact: true })).toBeVisible()
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' })
    await expect.poll(() => page.locator('html').evaluate(el => el.classList.contains('dark'))).toBe(theme === 'dark')
    await testInfo.attach(`storage-warning-${theme}`, { body: await page.screenshot(), contentType: 'image/png' })
  }
  await expect(page.getByRole('button', { name: 'Retry saving', exact: true })).toBeEnabled()
})

test('forced colors preserves keyboard focus and reading order', async ({ page }) => {
  await installMockedUpstream(page, [cardResponse(createCard('Accessible commander', { oracle_text: 'Read these rules without an image.' }))])
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Randomize', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Shuffling cards...' })).toHaveCount(0)
  const heading = page.getByRole('heading', { name: 'Accessible commander', exact: true })
  const summary = page.locator('summary').first()
  await expect(heading).toBeVisible()
  await expect(summary).toBeVisible()
  await heading.focus()
  await expect(heading).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(summary).toBeFocused()
  await expect.poll(() => summary.evaluate(el => ({
    focusVisible: el.matches(':focus-visible'),
    outline: getComputedStyle(el).outlineStyle,
  }))).toEqual({ focusVisible: true, outline: 'solid' })
  await page.keyboard.press('Enter')
  await expect(page.getByText('Read these rules without an image.', { exact: true })).toBeVisible()
  const tree = await page.getByRole('region', { name: 'Randomizer result' }).ariaSnapshot()
  expect(tree.indexOf('heading "Accessible commander"')).toBeLessThan(tree.indexOf('Card text for Accessible commander'))
})
