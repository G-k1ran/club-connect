// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { State } from './ui'

afterEach(cleanup)
describe('Campus data status', () => {
  it('communicates loading and errors accessibly', () => {
    const { rerender } = render(
      <State loading error={null}>
        Events
      </State>,
    )
    expect(screen.getByRole('status').textContent).toMatch(/Loading campus data/)
    rerender(
      <State loading={false} error={new Error('Could not load events')}>
        Events
      </State>,
    )
    expect(screen.getByRole('alert').textContent).toBe('Could not load events')
  })
  it('distinguishes empty results from loaded content', () => {
    const { rerender } = render(
      <State loading={false} error={null} empty>
        Events
      </State>,
    )
    expect(screen.queryByText('Events')).toBeNull()
    expect(screen.getByText(/Nothing to show/)).toBeTruthy()
    rerender(
      <State loading={false} error={null}>
        Events
      </State>,
    )
    expect(screen.getByText('Events')).toBeTruthy()
  })
})
