import type { Page } from '@playwright/test'

/** Starts with no account, makes a party on this device, and returns its id. */
export async function startLocalParty(page: Page): Promise<string> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Continue locally' }).click()
  await page.getByRole('button', { name: 'Initialize First Event' }).click()
  await page.waitForURL(/\/event\/[^/?]+/)
  return new URL(page.url()).pathname.split('/')[2]
}

export async function openModule(page: Page, name: string) {
  const id = await startLocalParty(page)
  await page.goto(`/event/${id}/${name}`)
}
