import { expect, test } from '@playwright/test'

test('public directory shows real clubs and responds to search', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Campus life, connected.' })).toBeVisible()
  await page.getByRole('link', { name: 'Explore clubs' }).click()
  await expect(page.getByRole('heading', { name: 'Computing Society (Demo)' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Search clubs' }).fill('Creative')
  await expect(page.getByRole('heading', { name: 'Creative Arts Collective (Demo)' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Computing Society (Demo)' })).toHaveCount(0)
})

test('signed-out dashboard redirects, then a real student can sign in', async ({ page }) => {
  const password = process.env.DEMO_PASSWORD
  if (!password) throw new Error('DEMO_PASSWORD is required for browser integration tests.')
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email address').fill('student@demo.clubconnect.test')
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Welcome, Demo Student' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'My clubs' })).toBeVisible()
})

test('capture verified desktop and mobile homepages', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Computing Society (Demo)' })).toBeVisible()
  if (process.env.CAPTURE_SCREENSHOTS === '1')
    await page.screenshot({
      path: `../docs/screenshots/home-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    })
})

test('calendar filters live events and exports an ICS file', async ({ page }) => {
  await page.goto('/calendar')
  await expect(page.getByRole('heading', { name: 'Campus calendar' })).toBeVisible()
  await page.getByLabel('View mode').selectOption('list')
  await expect(page.getByText('Build Night (Demo)', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Details' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download ICS' }).click()
  expect((await download).suggestedFilename()).toBe('club-connect-event.ics')
})

test('public search and responsive navigation use the live application', async ({ page }) => {
  await page.goto('/search')
  await page.getByRole('textbox', { name: 'Search campus' }).fill('Computing')
  await expect(page.getByRole('heading', { name: 'Computing Society (Demo)' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  )
})

test('event sign-in returns visitors to the event they selected', async ({ page }) => {
  const password = process.env.DEMO_PASSWORD
  if (!password) throw new Error('DEMO_PASSWORD is required for browser integration tests.')
  await page.goto('/events')
  const event = page.getByRole('article').filter({ hasText: 'Build Night (Demo)' })
  await event.getByRole('link', { name: 'Sign in to register' }).click()
  const passwordField = page.getByLabel('Password', { exact: true })
  await page.getByLabel('Email address').fill('student@demo.clubconnect.test')
  await passwordField.fill(password)
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(passwordField).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(passwordField).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/events#event-[a-f0-9-]+$/)
  await expect(event).toBeFocused()
})

test('event search explains an empty result and restores the list when cleared', async ({ page }) => {
  await page.goto('/events')
  await expect(page.getByRole('heading', { name: 'Build Night (Demo)' })).toBeVisible()
  const search = page.getByRole('textbox', { name: 'Search events' })
  await search.fill('no matching event search term')
  await expect(page.getByText('No events match your filters.')).toBeVisible()
  await search.clear()
  await expect(page.getByRole('heading', { name: 'Build Night (Demo)' })).toBeVisible()
  await page.getByText('More', { exact: true }).click()
  await expect(page.getByRole('link', { name: 'Event check-in' })).toBeVisible()
})
