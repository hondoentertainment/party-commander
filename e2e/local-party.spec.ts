import { expect, test } from '@playwright/test'
import { startLocalParty } from './helpers'

/** The whole no-account path: make a party, plan it, come back, and run it. */
test('a party made without an account survives a reload and runs the night', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-06-05T18:00'))
  const eventId = await startLocalParty(page)

  await page.goto(`/event/${eventId}/plan`)
  await page.getByLabel('Party name').fill('Roof party')
  await page.getByLabel('Starts').fill('2027-06-05T19:00')
  await page.getByLabel('Where').fill('Fifth floor')
  await page.reload()
  await expect(page.getByLabel('Party name')).toHaveValue('Roof party')
  await expect(page.getByLabel('Starts')).toHaveValue('2027-06-05T19:00')

  await page.goto(`/event/${eventId}/live`)
  await expect(page.getByText('Starts in 1 h')).toBeVisible()
  await page.getByRole('button', { name: /^Mark done: Confirm venue/ }).click()
  await expect(page.getByText('1 of 8 done')).toBeVisible()

  await page.goto('/')
  await expect(page.getByText('Roof party').first()).toBeVisible()
})
