import { test, expect } from '@playwright/test'
import { startLocalParty } from './helpers'


test.describe('Party Planning App', () => {
  test('loads home page and shows party command center or auth', async ({ page }) => {
    await page.goto('/')
    await expect(
      page.getByRole('heading', { name: /Party Command|My Party|Create your account|Welcome back|Intelligence Hub/i }).first()
    ).toBeVisible()
  })

  test('can navigate to Budget page', async ({ page }) => {
    const eventId = await startLocalParty(page)
    await page.goto(`/event/${eventId}/budget`)
    await expect(page.getByRole('heading', { level: 2, name: /budget/i })).toBeVisible()
    await expect(page.getByText(/total spent/i)).toBeVisible()
  })

  test('skip link is focusable and activates via keyboard', async ({ page }) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skipLink = page.getByRole('link', { name: /skip to main content/i })
    await expect(skipLink).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#main-content')).toBeInViewport()
  })

  test('Budget remove shows confirmation and removes on confirm', async ({ page }) => {
    const eventId = await startLocalParty(page)
    await page.goto(`/event/${eventId}/budget`)
    await page.getByPlaceholder(/ice, cups, napkins/i).fill('Test item')
    await page.getByPlaceholder(/24\.99/i).fill('25')
    await page.getByRole('button', { name: /add item/i }).click()
    await expect(page.locator('input[value="Test item"]')).toBeVisible()

    await page.getByRole('button', { name: /remove/i }).first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText(/remove "test item"/i)).toBeVisible()

    await dialog.getByRole('button', { name: /^remove$/i }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page.locator('input[value="Test item"]')).not.toBeVisible()
  })
})
