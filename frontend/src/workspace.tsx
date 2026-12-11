import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CalendarDays, LayoutGrid, LogOut, Menu, Users } from 'lucide-react'
import {
  api,
  pretty,
  time,
  type Club,
  type Event,
  type Booking,
  type Membership,
  type Notice,
  type Application,
} from './api'
import { Brand, Button, State, useAuth } from './ui'
import { ThemeButton } from './public'
import { AttendanceTools, StudentProgress } from './attendance'
import { Recommendations } from './discovery'
import { FeedbackSummary } from './community'
import { Attachment, Avatar, ClubLogo } from './attachments'

export function Workspace() {
  const { ready, profile, update } = useAuth()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const logout = useMutation({
    mutationFn: () => api('/auth/logout', 'POST'),
    onSuccess: () => {
      update(null)
      navigate('/login')
    },
  })
  if (!ready) return <p className="state">Restoring your session…</p>
  if (!profile) return <Navigate to="/login" replace />
  return (
    <div className="workspace">
      <aside className={menu ? 'sidebar expanded' : 'sidebar'}>
        <Brand />
        <nav aria-label="Workspace navigation">
          <NavLink to="/dashboard" end onClick={() => setMenu(false)}>
            <LayoutGrid size={18} /> Overview
          </NavLink>
          <NavLink to="/dashboard/notifications" onClick={() => setMenu(false)}>
            <Bell size={18} /> Notifications
          </NavLink>
          <Link to="/clubs" onClick={() => setMenu(false)}>
            <Users size={18} /> Club directory
          </Link>
          <Link to="/events" onClick={() => setMenu(false)}>
            <CalendarDays size={18} /> Campus events
          </Link>
          {profile.role === 'STUDENT' && <Link to="/check-in" onClick={() => setMenu(false)}>Event check-in</Link>}
          <NavLink to="/dashboard/profile" onClick={() => setMenu(false)}>Profile settings</NavLink>
          <NavLink to="/dashboard/assistant" onClick={() => setMenu(false)}>Campus assistant</NavLink>
          <NavLink to="/dashboard/analytics" onClick={() => setMenu(false)}>Analytics</NavLink>
          {['STUDENT', 'CLUB_HEAD'].includes(profile.role) && (
            <NavLink to="/dashboard/recruitment" onClick={() => setMenu(false)}>Recruitment</NavLink>
          )}
          {profile.role !== 'STUDENT' && <NavLink to="/dashboard/finance" onClick={() => setMenu(false)}>Club budgets</NavLink>}
          {profile.role === 'SUPER_ADMIN' && (
            <NavLink to="/dashboard/administration" onClick={() => setMenu(false)}>Administration</NavLink>
          )}
        </nav>
        <div className="sidebar-end">
          <div className="workspace-identity">
            <Avatar accountId={profile.id} name={profile.displayName} size={38} />
            <div>
              <strong>{profile.displayName}</strong>
              <small>{pretty(profile.role)}</small>
            </div>
          </div>
          <Button outlined disabled={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut size={16} /> Sign out
          </Button>
          {logout.error && <p role="alert">{logout.error.message}</p>}
        </div>
      </aside>
      <div>
        <header className="workspace-top">
          <Button
            outlined
            className="mobile-menu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu size={20} />
          </Button>
          <span>{profile.role === 'STUDENT' ? 'My campus' : pretty(profile.role) + ' workspace'}</span>
          <div className="workspace-top-actions">
            <Avatar accountId={profile.id} name={profile.displayName} size={36} />
            <ThemeButton />
          </div>
        </header>
        <main className="workspace-main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
export function Dashboard() {
  const { profile } = useAuth()
  return profile?.role === 'STUDENT' ? <Student /> : <Management />
}
function Student() {
  const { profile } = useAuth()
  const query = useQueryClient()
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: () => api<Booking[]>('/me/registrations') })
  const memberships = useQuery({
    queryKey: ['memberships'],
    queryFn: () => api<Membership[]>('/me/memberships'),
  })
  const cancel = useMutation({
    mutationFn: (id: string) => api('/events/' + id + '/registration', 'DELETE'),
    onSuccess: () => void query.invalidateQueries({ queryKey: ['bookings'] }),
  })
  return (
    <>
      <h1>Welcome, {profile?.displayName}</h1>
      <p className="lede">See what you’ve signed up for and find your next event.</p>
      <div className="actions dashboard-shortcuts" aria-label="Student quick actions">
        <Button asChild>
          <Link to="/events">
            <CalendarDays size={17} /> Find an event
          </Link>
        </Button>
        <Button outlined asChild>
          <Link to="/clubs">
            <Users size={17} /> Find a club
          </Link>
        </Button>
        <Button outlined asChild>
          <Link to="/check-in">Check in to an event</Link>
        </Button>
      </div>
      <div className="dashboard-grid">
        <section className="card">
          <div className="section-head">
            <h2>My event registrations</h2>
            <Link to="/events">Browse events</Link>
          </div>
          {cancel.error && (
            <p className="error" role="alert">
              {cancel.error.message}
            </p>
          )}
          <State loading={bookings.isPending} error={bookings.error}>
            {bookings.data?.length === 0 && (
              <p className="state">Your registrations will appear here once you book an event.</p>
            )}
            {bookings.data?.map((r) => (
              <div className="row" key={r.eventId}>
                <div className="club-name-line">
                  {r.clubId && <ClubLogo clubId={r.clubId} name={r.clubName ?? ''} size={38} />}
                  <div>
                    <strong>{r.title}</strong>
                    <small>
                      {time(r.startsAt)} · {pretty(r.status)}
                    </small>
                    {r.clubName && <small>{r.clubName}</small>}
                    {r.reason && <small>{r.reason}</small>}
                  </div>
                </div>
                {r.status !== 'CANCELLED' && Date.parse(r.startsAt) > Date.now() && (
                  <Button
                    outlined
                    disabled={cancel.isPending}
                    onClick={() => {
                      if (confirm('Cancel this event registration?')) cancel.mutate(r.eventId)
                    }}
                  >
                    Cancel registration
                  </Button>
                )}
              </div>
            ))}
          </State>
        </section>
        <section className="card">
          <div className="section-head">
            <h2>My clubs</h2>
            <Link to="/clubs">Browse clubs</Link>
          </div>
          <State
            loading={memberships.isPending}
            error={memberships.error}
            empty={!memberships.data?.length}
          >
            {memberships.data?.map((r) => (
              <div className="row" key={r.clubId}>
                <div className="club-name-line">
                  <ClubLogo clubId={r.clubId} name={r.name} size={38} />
                  <strong>{r.name}</strong>
                </div>
                <span className="tag">{pretty(r.status)}</span>
              </div>
            ))}
          </State>
        </section>
      </div>
      <StudentProgress />
      <Recommendations />
    </>
  )
}
function Management() {
  const { profile } = useAuth()
  const head = profile?.role === 'CLUB_HEAD',
    faculty = profile?.role === 'FACULTY_COORDINATOR',
    admin = profile?.role === 'SUPER_ADMIN',
    canManageEvents = head || admin
  const query = useQueryClient()
  const clubs = useQuery({ queryKey: ['managed-clubs'], queryFn: () => api<Club[]>('/management/clubs') })
  const events = useQuery({
    queryKey: ['managed-events'],
    queryFn: () => api<Event[]>('/management/events'),
  })
  const applications = useQuery({
    queryKey: ['applications'],
    queryFn: () => api<Application[]>('/management/memberships'),
    enabled: head,
  })
  const [show, setShow] = useState(false)
  const [editing, setEditing] = useState<Event>()
  const onSaved = () => {
    setShow(false)
    setEditing(undefined)
    void query.invalidateQueries({ queryKey: ['managed-events'] })
  }
  const change = useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: string; note?: string }) =>
      api('/management/events/' + id + '/' + action, 'POST', { note }),
    onSuccess: () => {
      void query.invalidateQueries({ queryKey: ['managed-events'] })
      void query.invalidateQueries({ queryKey: ['events'] })
    },
  })
  const decide = useMutation({
    mutationFn: ({ row, approve }: { row: Application; approve: boolean }) =>
      api('/management/clubs/' + row.clubId + '/memberships/' + row.accountId, 'POST', { approve }),
    onSuccess: () => void query.invalidateQueries({ queryKey: ['applications'] }),
  })
  return (
    <>
      <h1>{head ? 'Club management' : faculty ? 'Faculty coordination' : 'Campus administration'}</h1>
      <p className="lede">{profile?.displayName}</p>
      <section className="card manage">
        <div className="section-head">
          <h2>Clubs in scope</h2>
          {canManageEvents && !!clubs.data?.length && (
            <Button
              onClick={() => {
                setEditing(undefined)
                setShow(!show)
              }}
            >
              {show ? 'Close form' : 'Create event'}
            </Button>
          )}
        </div>
        <State loading={clubs.isPending} error={clubs.error} empty={!clubs.data?.length}>
          {clubs.data?.map((c) => (
            <article className="card manage" key={c.id}>
              <div className="club-name-line">
                <ClubLogo clubId={c.id} name={c.name} size={56} />
                <strong>{c.name}</strong>
              </div>
              {canManageEvents && (
                <details>
                  <summary>Club images</summary>
                  <ClubLogo clubId={c.id} name={c.name} size={88} />
                  <Attachment kind="CLUB_LOGO" target={c.id} label="logo" upload />
                  <Attachment kind="CLUB_COVER" target={c.id} label="cover image" upload />
                </details>
              )}
              {admin && (
                <details>
                  <summary>Edit club information</summary>
                  <ClubEditor club={c} />
                </details>
              )}
            </article>
          ))}
        </State>
        {show && clubs.data && (
          <Draft key={editing?.id ?? 'new'} clubs={clubs.data} item={editing} done={onSaved} />
        )}
      </section>
      <section className="card manage">
        <h2>{faculty ? 'Event review' : 'Club events'}</h2>
        {change.error && (
          <p className="error" role="alert">
            {change.error.message}
          </p>
        )}
        <State loading={events.isPending} error={events.error} empty={!events.data?.length}>
          {events.data?.map((e) => (
            <div className="row" key={e.id}>
              <div className="club-name-line">
                <ClubLogo clubId={e.clubId} name={e.clubName} size={36} />
                <div>
                  <strong>{e.title}</strong>
                  <small>
                    {e.clubName} · {pretty(e.status)}
                  </small>
                  {e.decisionNote && <small>{e.decisionNote}</small>}
                </div>
              </div>
              <div className="actions">
                {canManageEvents && ['DRAFT', 'REJECTED'].includes(e.status) && (
                  <Button
                    disabled={change.isPending}
                    onClick={() => change.mutate({ id: e.id, action: 'submit' })}
                  >
                    Submit for approval
                  </Button>
                )}
                {canManageEvents && ['DRAFT', 'REJECTED'].includes(e.status) && (
                  <Button
                    outlined
                    onClick={() => {
                      setEditing(e)
                      setShow(true)
                      document.getElementById('draft-editor')?.scrollIntoView()
                    }}
                  >
                    Edit draft
                  </Button>
                )}
                {canManageEvents &&
                  ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'REJECTED'].includes(e.status) && (
                    <Button
                      outlined
                      disabled={change.isPending}
                      onClick={() => {
                        const note = prompt('Why is this event being cancelled?')
                        if (note?.trim()) change.mutate({ id: e.id, action: 'cancel', note })
                      }}
                    >
                      Cancel event
                    </Button>
                  )}
                {canManageEvents && e.status === 'APPROVED' && (
                  <Button
                    disabled={change.isPending}
                    onClick={() => change.mutate({ id: e.id, action: 'publish' })}
                  >
                    Publish
                  </Button>
                )}
                {head && ['PUBLISHED', 'ONGOING'].includes(e.status) && (
                  <>
                    <AttendanceTools eventId={e.id} />
                    <Button
                      outlined
                      disabled={change.isPending}
                      onClick={() => {
                        if (confirm('Complete this event and finalize attendance?'))
                          change.mutate({ id: e.id, action: 'complete' })
                      }}
                    >
                      Complete event
                    </Button>
                  </>
                )}
                {e.status === 'COMPLETED' && <FeedbackSummary eventId={e.id} />}
                {canManageEvents && (
                  <details>
                    <summary>Event banner</summary>
                    <Attachment kind="EVENT_BANNER" target={e.id} label="banner image" upload />
                  </details>
                )}
                {faculty && e.status === 'PENDING_APPROVAL' && (
                  <>
                    <Button
                      disabled={change.isPending}
                      onClick={() => change.mutate({ id: e.id, action: 'approve' })}
                    >
                      Approve
                    </Button>
                    <Button
                      outlined
                      disabled={change.isPending}
                      onClick={() => {
                        const note = prompt('Enter a rejection reason')
                        if (note?.trim()) change.mutate({ id: e.id, action: 'reject', note })
                      }}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </State>
      </section>
      {head && (
        <section className="card manage">
          <h2>Membership applications</h2>
          {decide.error && (
            <p className="error" role="alert">
              {decide.error.message}
            </p>
          )}
          <State
            loading={applications.isPending}
            error={applications.error}
            empty={!applications.data?.length}
          >
            {applications.data?.map((row) => (
              <div className="row" key={row.clubId + row.accountId}>
                <div className="club-name-line">
                  <ClubLogo clubId={row.clubId} name={row.clubName} size={36} />
                  <div>
                    <strong>{row.displayName}</strong>
                    <small>{row.clubName}</small>
                  </div>
                </div>
                <div className="actions">
                  <Button disabled={decide.isPending} onClick={() => decide.mutate({ row, approve: true })}>
                    Approve
                  </Button>
                  <Button
                    outlined
                    disabled={decide.isPending}
                    onClick={() => decide.mutate({ row, approve: false })}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </State>
        </section>
      )}
    </>
  )
}
function ClubEditor({ club }: { club: Club }) {
  const query = useQueryClient()
  const [saved, setSaved] = useState(false)
  const save = useMutation({
    mutationFn: (body: unknown) => api('/admin/clubs/' + club.id, 'PUT', body),
    onSuccess: () => {
      setSaved(true)
      void query.invalidateQueries({ queryKey: ['managed-clubs'] })
      void query.invalidateQueries({ queryKey: ['clubs'] })
    },
  })
  return (
    <form
      className="draft"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        save.mutate({
          name: data.get('name'),
          category: data.get('category'),
          description: data.get('description'),
          featured: data.get('featured') === 'on',
        })
      }}
    >
      <label>
        Club name
        <input name="name" defaultValue={club.name} maxLength={120} required />
      </label>
      <label>
        Category
        <input name="category" defaultValue={club.category} maxLength={50} required />
      </label>
      <label>
        Description
        <textarea name="description" defaultValue={club.description} maxLength={2000} required />
      </label>
      <label>
        <span>
          <input className="inline-check" name="featured" type="checkbox" defaultChecked={club.featured} />{' '}
          Feature this club in discovery
        </span>
      </label>
      {save.error && (
        <p className="error" role="alert">
          {save.error.message}
        </p>
      )}
      {saved && (
        <p className="state" role="status">
          Club information saved.
        </p>
      )}
      <Button disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save club information'}</Button>
    </form>
  )
}
function Draft({ clubs, item, done }: { clubs: Club[]; item?: Event; done: () => void }) {
  const selectedTime = (value?: string) =>
    value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : undefined
  const save = useMutation({
    mutationFn: (body: unknown) =>
      api(item ? '/management/events/' + item.id : '/management/events', item ? 'PUT' : 'POST', body),
    onSuccess: done,
  })
  return (
    <form
      id="draft-editor"
      className="draft"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const date = (name: string) => String(data.get(name)) + ':00+05:30'
        save.mutate({
          clubId: data.get('clubId'),
          title: data.get('title'),
          description: data.get('description'),
          venue: data.get('venue'),
          category: data.get('category'),
          startsAt: date('startsAt'),
          endsAt: date('endsAt'),
          deadline: date('deadline'),
          capacity: Number(data.get('capacity')),
          points: Number(data.get('points')),
          certificate: data.get('certificate') === 'on',
        })
      }}
    >
      <label>
        Club
        <select name="clubId" defaultValue={item?.clubId}>
          {clubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Event title
        <input maxLength={150} name="title" defaultValue={item?.title} required />
      </label>
      <label>
        Venue
        <input maxLength={160} name="venue" defaultValue={item?.venue} required />
      </label>
      <label>
        Category
        <input maxLength={60} name="category" defaultValue={item?.category} required />
      </label>
      <label>
        Description
        <textarea maxLength={4000} name="description" defaultValue={item?.description} required />
      </label>
      <label>
        Start (IST)
        <input type="datetime-local" name="startsAt" defaultValue={selectedTime(item?.startsAt)} required />
      </label>
      <label>
        End (IST)
        <input type="datetime-local" name="endsAt" defaultValue={selectedTime(item?.endsAt)} required />
      </label>
      <label>
        Registration deadline (IST)
        <input type="datetime-local" name="deadline" defaultValue={selectedTime(item?.deadline)} required />
      </label>
      <label>
        Capacity
        <input type="number" name="capacity" defaultValue={item?.capacity} min={1} max={10000} required />
      </label>
      <label>
        Activity points
        <input type="number" name="points" min={0} max={500} defaultValue={item?.points ?? 0} required />
      </label>
      <label>
        <span>
          <input
            className="inline-check"
            name="certificate"
            type="checkbox"
            defaultChecked={item?.certificate}
          />{' '}
          Award certificates to attendees
        </span>
      </label>
      {save.error && (
        <p className="error" role="alert">
          {save.error.message}
        </p>
      )}
      <Button disabled={save.isPending}>{item ? 'Save event changes' : 'Save draft'}</Button>
    </form>
  )
}
export function Notifications() {
  const query = useQueryClient()
  const notices = useQuery({
    queryKey: ['notices'],
    queryFn: () => api<Notice[]>('/me/notifications'),
    refetchInterval: 15000,
  })
  const read = useMutation({
    mutationFn: () => api('/me/notifications/read', 'POST'),
    onSuccess: () => void query.invalidateQueries({ queryKey: ['notices'] }),
  })
  const { profile } = useAuth()
  useEffect(() => {
    if (!profile) return
    let closing = false
    let socket: WebSocket | undefined
    let retries = 0
    let timer: number | undefined
    const reconnect = () => {
      if (!closing) timer = window.setTimeout(connect, Math.min(30000, 1000 * 2 ** retries++))
    }
    async function connect() {
      try {
        const { ticket } = await api<{ ticket: string }>('/me/notifications/ticket', 'POST')
        if (closing) return
        const url = new URL('/api/v1/public/notifications/socket', location.origin)
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
        url.searchParams.set('ticket', ticket)
        socket = new WebSocket(url)
        socket.onmessage = () => {
          retries = 0
          void query.invalidateQueries({ queryKey: ['notices'] })
        }
        socket.onclose = reconnect
      } catch {
        reconnect()
      }
    }
    void connect()
    return () => {
      closing = true
      clearTimeout(timer)
      socket?.close()
    }
  }, [profile, query])
  return (
    <>
      <div className="section-head">
        <h1>Notifications</h1>
        {notices.data?.some((n) => !n.readAt) && (
          <Button outlined disabled={read.isPending} onClick={() => read.mutate()}>
            Mark all as read
          </Button>
        )}
      </div>
      {read.error && (
        <p className="error" role="alert">
          {read.error.message}
        </p>
      )}
      <State loading={notices.isPending} error={notices.error} empty={!notices.data?.length}>
        <div className="card">
          {notices.data?.map((n) => (
            <div className="row" key={n.id}>
              <div>
                <strong>{n.message}</strong>
                <small>{time(n.createdAt)}</small>
              </div>
              {!n.readAt && <span className="tag">Unread</span>}
            </div>
          ))}
        </div>
      </State>
    </>
  )
}
