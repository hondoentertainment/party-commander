import { expect, test, type Page } from '@playwright/test'
import { openModule } from './helpers'

test('an invite link sends someone with no account to sign in first', async ({ page }) => {
  await page.goto('/invite/party/test-token-123')
  await page.waitForURL((url) => url.pathname === '/')
})

test.describe('Events', () => {
  test.beforeEach(({ page }) => openModule(page, 'events'))

  async function addEvent(page: Page, name: string) {
    await page.getByLabel('Event name').fill(name)
    await page.getByRole('button', { name: 'Add event' }).click()
    await expect(page.getByLabel('Event name')).toHaveValue('')
  }

  const inList = (page: Page, name: string) => page.locator(`input[value="${name}"]`)

  test('adds, renames, and keeps an event', async ({ page }) => {
    await addEvent(page, 'Rooftop drinks')
    await inList(page, 'Rooftop drinks').fill('Garden drinks')
    await expect(inList(page, 'Garden drinks')).toBeVisible()
    await page.reload()
    await expect(inList(page, 'Garden drinks')).toBeVisible()
  })

  test('asks before removing an event', async ({ page }) => {
    await addEvent(page, 'Brunch')
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('Remove "Brunch"?')
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(inList(page, 'Brunch')).toHaveCount(0)
  })
})

test.describe('Team roles', () => {
  test.beforeEach(({ page }) => openModule(page, 'leads'))

  test('assigns a person, then clears them', async ({ page }) => {
    const lead = page.getByPlaceholder('Lead name').first()
    await lead.fill('Alice')
    await expect(page.getByPlaceholder('Phone')).toBeVisible()
    await lead.clear()
    await expect(page.getByPlaceholder('Phone')).toHaveCount(0)
  })
})

test.describe('Drinks', () => {
  test.beforeEach(({ page }) => openModule(page, 'drinks'))

  test('suggests drinks for the theme and takes a custom one', async ({ page }) => {
    await expect(page.locator('input[value="Old Fashioned"]')).toBeVisible()
    await page.getByRole('button', { name: /add custom drink/i }).click()
    await expect(page.locator('input[value="New Drink"]')).toBeVisible()
  })
})
