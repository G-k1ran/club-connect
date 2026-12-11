// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Avatar } from './attachments'
import { exportEvent } from './calendar'
import type { Event } from './api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('profile pictures', () => {
  it('shows initials when an account has not uploaded a picture', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"detail":"Attachment not found."}', { status: 404 })),
    )
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <Avatar accountId="student-1" name="Kiran Kumar" />
      </QueryClientProvider>,
    )
    const avatar = await screen.findByRole('img', { name: 'Kiran Kumar profile picture' })
    expect(avatar.textContent).toContain('KK')
  })
})

describe('calendar reminders', () => {
  it('exports an event with its venue, IST timestamps and a 30-minute alert', async () => {
    const event: Event = {
      id: 'event-1',
      clubId: 'club-1',
      clubName: 'Robotics',
      title: 'Robot showcase',
      description: 'Campus demonstration',
      category: 'Technical',
      venue: 'CBIT Auditorium',
      startsAt: '2027-01-10T04:30:00Z',
      endsAt: '2027-01-10T06:30:00Z',
      deadline: '2027-01-09T04:30:00Z',
      capacity: 100,
      points: 5,
      certificate: false,
      status: 'PUBLISHED',
    }
    let exported: Blob | undefined
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        exported = blob
        return 'blob:calendar-test'
      },
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    exportEvent(event)
    expect(exported).toBeDefined()
    const reader = new FileReader()
    const ics = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsText(exported!)
    })
    expect(ics).toContain('LOCATION:CBIT Auditorium')
    expect(ics).toContain('BEGIN:VALARM\r\nTRIGGER:-PT30M')
    expect(ics).toContain('ACTION:DISPLAY')
    expect(ics).toContain('DTSTART:20270110T043000Z')
  })
})
