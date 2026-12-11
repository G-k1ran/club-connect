import { expect, test } from '@playwright/test'

test('roadmap clearly labels available features and upcoming work', async ({ page }) => {
  await page.goto('/roadmap', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'What’s ready. What’s next.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Club discovery and photos' })).toBeVisible()
  await expect(page.getByText('Coming soon').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /official CBIT Students’ Clubs page/ })).toHaveAttribute('href', /cbit\.ac\.in/)
})

test('public directory shows CBIT clubs and filters the real directory', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: /Find your people/ })).toBeVisible()
  await page.getByRole('link', { name: 'Explore the campus' }).click()
  await expect(page).toHaveURL(/\/clubs$/)
  await expect(page.getByRole('heading', { name: 'Club directory' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Chaitanya Chaaya' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search clubs' }).fill('ASME')
  await expect(page.getByRole('heading', { name: /ASME/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'ASTRA' })).toHaveCount(0)
})

test('club cards align their actions and use a responsive column grid', async ({ page }, testInfo) => {
  await page.goto('/clubs', { waitUntil: 'domcontentloaded' })
  const grid = page.locator('.club-grid')
  await expect(grid.locator(':scope > .card').first()).toBeVisible()
  const columns = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(testInfo.project.name === 'desktop' ? 3 : 1)
  if (testInfo.project.name === 'desktop') {
    const actionBottoms = await grid.locator(':scope > .card').evaluateAll((cards) =>
      cards.slice(0, 3).map((card) => Math.round(card.querySelector('.actions')!.getBoundingClientRect().bottom)),
    )
    expect(Math.max(...actionBottoms) - Math.min(...actionBottoms)).toBeLessThanOrEqual(1)
  }
})

test('signed-out dashboard sends visitors to sign in', async ({ page }) => {
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
})

test('homepage quick actions remain available and the page fits mobile screens', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('complementary', { name: 'Quick actions' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Join a club/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  )
})

test('calendar navigation and view controls respond to input', async ({ page }) => {
  await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Campus calendar' })).toBeVisible()
  const period = page.locator('.section-head h2')
  const initialPeriod = await period.textContent()
  await page.getByRole('button', { name: 'Next period' }).click()
  await expect(period).not.toHaveText(initialPeriod ?? '')
  await page.getByRole('button', { name: 'Previous period' }).click()
  await page.getByLabel('View mode').selectOption('week')
  await expect(period).toContainText('–')
  await page.getByLabel('View mode').selectOption('list')
  await expect(page.locator('.calendar-scroll')).toHaveCount(0)
})

test('public search and responsive navigation use live club data', async ({ page }) => {
  await page.goto('/search', { waitUntil: 'domcontentloaded' })
  await page.getByRole('textbox', { name: 'Search campus' }).fill('Chaitanya')
  await expect(page.getByRole('heading', { name: 'Chaitanya Chaaya' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  )
})

test('event search explains empty results and More opens navigation', async ({ page }) => {
  await page.goto('/events', { waitUntil: 'domcontentloaded' })
  const search = page.getByRole('textbox', { name: 'Search events' })
  const initialEvents = await page.locator('.event-card h3').allTextContents()
  await search.fill('no matching event search term')
  await expect(page.locator('.event-card')).toHaveCount(0)
  await expect(page.getByText(/No .*events (match|have been posted)/)).toBeVisible()
  await search.clear()
  await expect(page.locator('.event-card h3')).toHaveCount(initialEvents.length)
  await page.getByText('More', { exact: true }).click()
  await expect(page.getByRole('link', { name: 'Event check-in' })).toBeVisible()
})

test('More remains available while moving between its pages', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByText('More', { exact: true }).click()
  await page.getByRole('link', { name: 'Calendar', exact: true }).click()
  await expect(page).toHaveURL(/\/calendar$/)
  await expect(page.getByRole('link', { name: 'Search', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/\/search$/)
  await expect(page.getByRole('link', { name: 'Recruitment', exact: true })).toBeVisible()
})
