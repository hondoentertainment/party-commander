import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PartyProvider } from '../../state/PartyContext'
import { defaultPartyState } from '../../state/defaults'
import { saveState } from '../../state/storage'
import { LivePage } from '../modules/LivePage'

function renderLive(date: string) {
  saveState({
    ...defaultPartyState,
    core: { ...defaultPartyState.core, date },
    timeline: {
      tasks: [
        { id: 'a', title: 'Fill the ice bucket', offsetHours: -1, status: 'not_started' },
        { id: 'b', title: 'Cut the cake', offsetHours: 2, status: 'not_started' },
      ],
    },
  })
  render(
    <PartyProvider>
      <MemoryRouter initialEntries={['/event/p1/live']}>
        <Routes>
          <Route path="/event/:eventId/live" element={<LivePage />} />
        </Routes>
      </MemoryRouter>
    </PartyProvider>,
  )
}

describe('LivePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-06-05T19:30'))
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('sends the host to set a start time when there is none', () => {
    renderLive('')
    expect(screen.getByRole('link', { name: /set the start time/i })).toHaveAttribute(
      'href',
      '/event/p1/plan',
    )
  })

  it('shows late work apart from what is next, and clears it when done', () => {
    renderLive('2027-06-05T19:00')
    expect(screen.getByText('Party on for 30 min')).toBeInTheDocument()

    const overdue = screen.getByRole('region', { name: 'Overdue' })
    expect(within(overdue).getByText('Fill the ice bucket')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Next' })).getByText('Cut the cake')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Mark done: Fill the ice bucket' }))
    expect(screen.queryByRole('region', { name: 'Overdue' })).not.toBeInTheDocument()
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument()
  })

  it('flags what is running low', () => {
    renderLive('2027-06-05T19:00')
    const napkins = screen.getByRole('button', { name: /napkins/i })
    expect(napkins).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(napkins)
    expect(napkins).toHaveAttribute('aria-pressed', 'true')
  })
})
