// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Avatar, ClubLogo } from './attachments'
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

describe('club logos', () => {
  it('shows an uploaded club image from the public logo endpoint', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Blob(['logo']), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        }),
      ),
    )
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:club-logo' })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ClubLogo clubId="club-1" name="Robotics" />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('img', { name: 'Robotics logo' })).toBeTruthy()
    await waitFor(() =>
      expect(document.querySelector('.club-logo img')?.getAttribute('src')).toBe('blob:club-logo'),
    )
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/attachments/public/demo/clubs/club-1/logo',
      expect.objectContaining({ method: 'GET' }),
    )
  })

  it('keeps the club initials visible when no image has been uploaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"detail":"Club logo not found."}', { status: 404 })),
    )
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ClubLogo clubId="club-1" name="Robotics Club" />
      </QueryClientProvider>,
    )
    expect((await screen.findByRole('img', { name: 'Robotics Club logo' })).textContent).toContain('RC')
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
