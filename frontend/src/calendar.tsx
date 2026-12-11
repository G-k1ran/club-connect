import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, institution, time, type Booking, type Event } from './api'
import { Button, State, useAuth } from './ui'
import { ClubLogo } from './attachments'
const DAY = 86400000
const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const key = (date: Date) => date.toISOString().slice(0, 10)
const campusDay = (timestamp: string) =>
  new Date(Date.parse(timestamp) + 330 * 60000).toISOString().slice(0, 10)
const monday = (date: Date) => new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * DAY)
const escape = (s: string) =>
  s
    .replaceAll('\\', '\\\\')
    .replaceAll('\r', '')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
const icsDate = (text: string) => new Date(text).toISOString().replace(/[-:]|\.\d{3}/g, '')
const clockTime = (text: string) =>
  new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(
    new Date(text),
  )
export function exportEvent(event: Event) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Club Connect//Campus events//EN',
    'BEGIN:VEVENT',
    'UID:' + event.id + '@clubconnect',
    'DTSTAMP:' + icsDate(new Date().toISOString()),
    'DTSTART:' + icsDate(event.startsAt),
    'DTEND:' + icsDate(event.endsAt),
    'SUMMARY:' + escape(event.title),
    'LOCATION:' + escape(event.venue),
    'DESCRIPTION:' + escape(event.description),
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Club Connect event starts in 30 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  const encoder = new TextEncoder()
  const folded = lines.map((line) => {
    const parts: string[] = []
    let part = ''
    for (const character of line) {
      if (encoder.encode(part + character).length > 75) {
        parts.push(part)
        part = ' '
      }
      part += character
    }
    parts.push(part)
    return parts.join('\r\n')
  })
  const href = URL.createObjectURL(
    new Blob([folded.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }),
  )
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = 'club-connect-event.ics'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
export function Calendar() {
  const { profile } = useAuth()
  const [view, setView] = useState('month')
  const [period, setPeriod] = useState(() => new Date(campusDay(new Date().toISOString()) + 'T00:00:00Z'))
  const [category, setCategory] = useState('')
  const [club, setClub] = useState('')
  const [personal, setPersonal] = useState(false)
  const [selected, setSelected] = useState<Event | null>(null)
  const events = useQuery({
    queryKey: ['events'],
    queryFn: () => api<Event[]>('/public/' + institution + '/events'),
  })
  const bookings = useQuery({
    queryKey: ['bookings'],
    queryFn: () => api<Booking[]>('/me/registrations'),
    enabled: personal && profile?.role === 'STUDENT',
  })
  const available = events.data ?? []
  const filtered = useMemo(
    () =>
      events.data?.filter(
        (e) =>
          (!category || e.category === category) &&
          (!club || e.clubId === club) &&
          (!personal || bookings.data?.some((b) => b.status === 'REGISTERED' && b.eventId === e.id)),
      ) ?? [],
    [events.data, category, club, personal, bookings.data],
  )
  const firstOfMonth = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth(), 1))
  const first = monday(view === 'week' ? period : firstOfMonth)
  const last = new Date(first.getTime() + 6 * DAY)
  const weekHeading = `${first.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })} – ${last.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}, ${last.getUTCFullYear()}`
  const slots = Array.from(
    { length: view === 'week' ? 7 : 42 },
    (_, index) => new Date(first.getTime() + index * DAY),
  )
  const move = (direction: number) => {
    setPeriod(
      view === 'week'
        ? new Date(period.getTime() + direction * 7 * DAY)
        : new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() + direction, 1)),
    )
  }
  return (
    <section className="wrap section">
      <h1>Campus calendar</h1>
      <p className="lede">Browse published events in India Standard Time.</p>
      <div className="actions filters">
        <select aria-label="View mode" value={view} onChange={(e) => setView(e.target.value)}>
          <option value="month">Month</option>
          <option value="week">Week</option>
          <option value="list">List</option>
        </select>
        <select
          aria-label="Calendar category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {[...new Set(available.map((e) => e.category))].sort().map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Calendar club" value={club} onChange={(e) => setClub(e.target.value)}>
          <option value="">All clubs</option>
          {[...new Map(available.map((e) => [e.clubId, e.clubName])).entries()].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {profile?.role === 'STUDENT' && (
          <label>
            <input
              className="inline-check"
              type="checkbox"
              checked={personal}
              onChange={(e) => setPersonal(e.target.checked)}
            />{' '}
            My registrations
          </label>
        )}
      </div>
      <State
        loading={events.isPending || (personal && bookings.isPending)}
        error={events.error ?? (personal ? bookings.error : null)}
      >
        {view === 'list' ? (
          <div className="card">
            {filtered.length ? (
              filtered.map((e) => (
                <div className="row" key={e.id}>
                  <div className="club-name-line">
                    <ClubLogo clubId={e.clubId} name={e.clubName} size={34} />
                    <div>
                      <strong>{e.title}</strong>
                      <small>
                        {e.clubName} · {time(e.startsAt)}
                      </small>
                    </div>
                  </div>
                  <Button outlined onClick={() => setSelected(e)}>
                    Details
                  </Button>
                </div>
              ))
            ) : (
              <p>No events match the filters.</p>
            )}
          </div>
        ) : (
          <>
            <div className="section-head">
              <Button outlined onClick={() => move(-1)} aria-label="Previous period">
                ←
              </Button>
              <h2>
                {view === 'week'
                  ? weekHeading
                  : firstOfMonth.toLocaleDateString('en-IN', {
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
              </h2>
              <Button outlined onClick={() => move(1)} aria-label="Next period">
                →
              </Button>
            </div>
            <div className="calendar-scroll" role="region" aria-label="Calendar dates; scroll horizontally on small screens" tabIndex={0}>
              <div className="calendar-grid">
                {weekday.map((day) => (
                  <span key={day} className="calendar-day">
                    {day}
                  </span>
                ))}
                {slots.map((date) => (
                  <div className="calendar-cell" key={key(date)}>
                    <time dateTime={key(date)}>{date.getUTCDate()}</time>
                    {filtered
                      .filter((e) => campusDay(e.startsAt) === key(date))
                      .map((e) => (
                        <button key={e.id} onClick={() => setSelected(e)}>
                          <span className="calendar-event-title">
                            <ClubLogo clubId={e.clubId} name={e.clubName} size={22} />
                            {e.title}
                          </span>
                          <small>{clockTime(e.startsAt)} IST</small>
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </State>
      {selected && (
        <div className="card calendar-details" role="region" aria-label="Event details">
          <div className="club-name-line">
            <ClubLogo clubId={selected.clubId} name={selected.clubName} size={48} />
            <div>
              <h2>{selected.title}</h2>
              <small>{selected.clubName}</small>
            </div>
          </div>
          <p>
            {time(selected.startsAt)} · {selected.venue}
          </p>
          <p>{selected.description}</p>
          <div className="actions">
            <Button onClick={() => exportEvent(selected)}>Add to calendar</Button>
            <Button outlined onClick={() => setSelected(null)}>
              Close details
            </Button>
          </div>
          <small>The calendar file includes a reminder 30 minutes before the event.</small>
        </div>
      )}
    </section>
  )
}
