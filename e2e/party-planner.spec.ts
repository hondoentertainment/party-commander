import { deflateRawSync } from 'node:zlib'
import { expect, test } from '@playwright/test'

const link = (guests: [string, number][]) =>
  '/import#' +
  deflateRawSync(
    JSON.stringify({
      v: 1,
      url: 'https://planner.test/events/e1',
      name: 'Roof party',
      startsAt: '2027-06-06T02:00:00.000Z',
      place: 'Fifth floor',
      playlist: '',
      guests,
      tasks: [['Move chairs', ''], ['Chill drinks', 'Ana']],
      afterwards: ['Send thanks'],
    }),
  ).toString('base64url')

test.use({ timezoneId: 'America/Los_Angeles', viewport: { width: 390, height: 844 } })

test('an event from party-planner runs the night and reports back', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { chimes: number }
    w.chimes = 0
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (when?: number) {
      w.chimes += 1
      return start.call(this, when)
    }
  })
  const chimes = () => page.evaluate(() => (window as unknown as { chimes: number }).chimes)
  await page.clock.install({ time: new Date('2027-06-05T18:00:00-07:00') })

  await page.goto(link([['Zoë', 2], ['Sam', 0]]))
  await expect(page.getByRole('heading', { name: 'Roof party' })).toBeVisible()
  await expect(page.getByText('4 people on the door list.')).toBeVisible()
  await page.getByLabel('Move chairs').fill('18:10')
  await page.getByLabel('Chill drinks').fill('18:40')
  await page.getByRole('button', { name: 'Run this party' }).click()

  await expect(page.getByText('Starts in 1 h')).toBeVisible()
  await expect(page.getByText(/6:40 PM, in 40 min · Ana/)).toBeVisible()
  await page.getByRole('button', { name: 'Turn on cues' }).click()
  await expect(page.getByText('Cues are on')).toBeVisible()
  expect(await chimes()).toBe(2)

  await page.clock.runFor('11:00')
  await expect(page.getByRole('region', { name: 'Overdue' })).toContainText('Move chairs')
  expect(await chimes()).toBe(4)
  await page.getByRole('button', { name: '15 min later' }).click()
  await expect(page.getByText(/6:55 PM, in 44 min · Ana/)).toBeVisible()
  await page.getByRole('button', { name: 'Undo 15 min' }).click()
  await expect(page.getByText(/6:40 PM, in 29 min · Ana/)).toBeVisible()

  // Check someone in, then open the event again with one more guest.
  const eventPath = new URL(page.url()).pathname.replace('/live', '')
  await page.goto(eventPath + '/entry')
  await page.getByRole('checkbox', { name: /Zoë/ }).or(page.getByRole('button', { name: /Zoë/ })).first().click()
  await page.goto(link([['Zoë', 2], ['Sam', 0], ['Lee', 0]]))
  await page.reload()
  await page.getByRole('button', { name: 'Update this party' }).click()
  await expect(page).toHaveURL(new RegExp(eventPath + '/live'))
  await expect(page.getByText(/3\s*of\s*5 arrived/)).toBeVisible()

  await page.goto(eventPath + '/post-party')
  await expect(page.getByRole('link', { name: 'Finish in Party Planner' })).toHaveAttribute(
    'href',
    'https://planner.test/events/e1/wrap-up?came=3',
  )
})

test('a link that was cut short says so', async ({ page }) => {
  await page.goto('/import#abc')
  await expect(page.getByRole('heading', { name: 'This link is incomplete' })).toBeVisible()
})
