import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CalendarDays, Compass, MapPin, Moon, Search, Sun, Users } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { api, institution, time, type Event, type Club, type Booking, type Membership } from './api'
import { Brand, Button, State, useAuth } from './ui'
import { ClubLogo } from './attachments'

export function ThemeButton() {
  const [dark, setDark] = useState(() => localStorage.getItem('club-theme') !== 'light')
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('club-theme', dark ? 'dark' : 'light')
  }, [dark])
  return (
    <Button outlined aria-label={dark ? 'Use light mode' : 'Use dark mode'} onClick={() => setDark(!dark)}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </Button>
  )
}
export function PublicLayout() {
  const { profile } = useAuth()
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="bar">
        <div className="wrap nav">
          <Brand />
          <nav aria-label="Public navigation">
            <NavLink to="/clubs">Clubs</NavLink>
            <NavLink to="/events">Events</NavLink>
            <details
              className="public-more"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false
                  event.currentTarget.querySelector('summary')?.focus()
                }
              }}
            >
              <summary>More</summary>
              <div>
                <NavLink to="/calendar">
                  Calendar
                </NavLink>
                <NavLink to="/search">
                  Search
                </NavLink>
                <NavLink to="/recruitment">
                  Recruitment
                </NavLink>
                <NavLink to="/roadmap">Roadmap</NavLink>
                <NavLink to="/check-in">
                  Event check-in
                </NavLink>
              </div>
            </details>
            <ThemeButton />
            <Button asChild>
              <Link to={profile ? '/dashboard' : '/login'}>{profile ? 'Dashboard' : 'Sign in'}</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer>
        <div className="wrap nav">
          <Brand />
          <p>Discover. Connect. Participate. Grow.</p>
        </div>
      </footer>
    </>
  )
}
function useClubs(search = '', category = '', page = 0) {
  return useQuery({
    queryKey: ['clubs', search, category, page],
    queryFn: ({ signal }) =>
      api<Club[]>(
        '/public/' +
          institution +
          '/clubs?' +
          new URLSearchParams({ q: search, category, page: String(page) }),
        'GET',
        undefined,
        signal,
      ),
  })
}
function useEvents() {
  return useQuery({
    queryKey: ['events'],
    queryFn: ({ signal }) => api<Event[]>('/public/' + institution + '/events', 'GET', undefined, signal),
  })
}
function ClubCard({ club, children }: { club: Club; children?: React.ReactNode }) {
  return (
    <article className="card">
      <div className="club-card-heading">
        <ClubLogo clubId={club.id} name={club.name} size={62} />
        <div>
          <span className="tag">{club.category}</span>
          <h3>{club.name}</h3>
        </div>
      </div>
      <p>{club.description}</p>
      <div className="actions">
        {children}
        {children && <Link to={'/clubs/' + club.id + '/discussions'}>Discussions</Link>}
      </div>
    </article>
  )
}
function EventCard({ event, children }: { event: Event; children?: React.ReactNode }) {
  return (
    <article className="card event-card" id={'event-' + event.id} tabIndex={-1}>
      <div className="club-card-heading event-card-heading">
        <ClubLogo clubId={event.clubId} name={event.clubName} size={52} />
        <div>
          <span className="tag">{event.category}</span>
          <h3>{event.title}</h3>
          <p>{event.clubName}</p>
        </div>
      </div>
      <div className="meta">
        <CalendarDays size={16} />
        {time(event.startsAt)}
      </div>
      <div className="meta">
        <MapPin size={16} />
        {event.venue}
      </div>
      <p>{event.description}</p>
      {children}
    </article>
  )
}
export function Home() {
  const clubs = useClubs()
  const events = useEvents()
  const reduced = useReducedMotion()
  const { profile } = useAuth()
  const featured = clubs.data?.filter((c) => c.featured).slice(0, 3)
  return (
    <>
      <section
        className="hero hero--studio"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty(
            '--pointer-x',
            `${((event.clientX - bounds.left) / bounds.width - 0.5) * 18}deg`,
          )
          event.currentTarget.style.setProperty(
            '--pointer-y',
            `${((event.clientY - bounds.top) / bounds.height - 0.5) * -18}deg`,
          )
        }}
      >
        <div className="wrap hero-grid">
          <motion.div
            className="hero-copy"
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <p className="eyebrow">
              <span className="signal-dot" /> CBIT CAMPUS · HYDERABAD, INDIA
            </p>
            <h1>
              Find your people.
              <br />
              <em>Make your mark.</em>
            </h1>
            <p className="hero-description">
              A campus is more than a place to study. Find the clubs, events and ideas that make it yours.
            </p>
            <div className="actions">
              <Button asChild>
                <Link to="/clubs">
                  Explore the campus <ArrowRight size={17} />
                </Link>
              </Button>
              <Button outlined asChild>
                <Link to={profile ? '/dashboard' : '/register'}>
                  {profile ? 'Open dashboard' : 'Create account'}
                </Link>
              </Button>
            </div>
          </motion.div>
          <div className="orbit-art" aria-hidden="true">
            <img
              className="orbit-image"
              src="/club-connect-logo.webp"
              alt="Club Connect chrome emblem under a starry sky"
            />
          </div>
          <aside className="hero-aside" aria-label="Quick actions">
            <Link to="/events">
              <CalendarDays />
              <section>
                <strong>Find an event</strong>
                <p>Browse upcoming campus events</p>
              </section>
            </Link>
            <Link to="/check-in">
              <Compass />
              <section>
                <strong>Check in to an event</strong>
                <p>Scan a QR code or enter your code</p>
              </section>
            </Link>
            <Link to="/clubs">
              <Users />
              <section>
                <strong>Join a club</strong>
                <p>Find a group and apply to join</p>
              </section>
            </Link>
          </aside>
        </div>
        <div className="hero-bottom wrap">
          <span>DISCOVER / CONNECT / PARTICIPATE / GROW</span>
          <a href="#campus-clubs">SCROLL TO EXPLORE</a>
        </div>
      </section>
      <div className="signal-strip" aria-label="Campus life, in motion">
        <div>
          CLUBS WITH PURPOSE <i>✳</i> EVENTS THAT BRING US TOGETHER <i>✳</i> IDEAS THAT GO PLACES <i>✳</i>{' '}
          THIS IS YOUR CAMPUS <i>✳</i>
        </div>
      </div>
      <section className="wrap section home-section" id="campus-clubs">
        <div className="section-head">
          <div>
            <p className="section-kicker">01 / FIND YOUR SCENE</p>
            <h2>Something starts here.</h2>
          </div>
          <Link to="/clubs">View directory</Link>
        </div>
        <State loading={clubs.isPending} error={clubs.error} empty={!featured?.length}>
          <div className="cards">
            {featured?.map((c) => (
              <ClubCard key={c.id} club={c} />
            ))}
          </div>
        </State>
      </section>
      <section className="wrap section home-section home-events">
        <div className="section-head">
          <div>
            <p className="section-kicker">02 / WHAT’S HAPPENING</p>
            <h2>Put it on your calendar.</h2>
          </div>
          <Link to="/events">Browse events</Link>
        </div>
        <State loading={events.isPending} error={events.error} empty={!events.data?.length}>
          <div className="cards">
            {events.data?.slice(0, 3).map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </State>
      </section>
      <section className="wrap section faq home-faq" id="help">
        <p className="section-kicker">03 / GOOD TO KNOW</p>
        <h2>New around here?</h2>
        <details>
          <summary>Which account do I need?</summary>
          <p>
            Students can <Link to="/register">create an account</Link> and verify their email. If you run a
            club or coordinate its events, ask your campus administrator to assign you access, then use the
            same <Link to="/login">sign-in page</Link>.
          </p>
        </details>
        <details>
          <summary>How do I join a club?</summary>
          <p>Verify your student account and apply through the club directory.</p>
        </details>
        <details>
          <summary>What if an event is full?</summary>
          <p>
            Register to join the waitlist. When a seat opens, the next student in line is promoted
            automatically.
          </p>
        </details>
      </section>
      <section className="wrap section home-roadmap">
        <div className="home-roadmap-copy">
          <p className="section-kicker">BUILT IN THE OPEN</p>
          <h2>See what’s ready and what’s next.</h2>
          <p>Check feature availability, setup notes, and the improvements planned for Club Connect.</p>
        </div>
        <Button outlined asChild><Link to="/roadmap">View product roadmap <ArrowRight size={16} /></Link></Button>
      </section>
    </>
  )
}

const roadmapItems = [
  { status: 'Available', title: 'Club discovery and photos', text: 'Browse the CBIT club directory. Official club page photos fill in where available; club administrators can upload and replace a club image, which appears throughout the site.' },
  { status: 'Waiting for club posts', title: 'Upcoming events', text: 'Event discovery, registration, calendar reminders, and approval workflows are in place. Upcoming listings appear when clubs submit and publish approved events.' },
  { status: 'Setup required', title: 'Email delivery', text: 'Account verification and password emails depend on the configured mail provider. Email verification has been exercised; delivery reliability depends on provider configuration.' },
  { status: 'Coming soon', title: 'AI generated assistance', text: 'The campus assistant has a search fallback. Generated answers need an AI model provider to be configured; no AI response is claimed when a model is unavailable.' },
  { status: 'Coming soon', title: 'Expanded end-to-end role testing', text: 'Automated coverage for the complete student, club head, faculty, and super admin journeys is still being expanded.' },
  { status: 'Coming soon', title: 'Docker-based migration test automation', text: 'The local migration test is skipped when Docker is unavailable. The hosted database migration is separate from that skipped local test.' },
  { status: 'Coming soon', title: 'Frontend bundle optimization', text: 'The production build succeeds, with a bundle-size advisory remaining. Further splitting and asset optimization are planned.' },
]

export function Roadmap() {
  return (
    <section className="wrap section roadmap-page">
      <p className="section-kicker">CLUB CONNECT / PRODUCT STATUS</p>
      <h1>What’s ready. What’s next.</h1>
      <p className="lede">A clear view of what you can use today and what still needs work.</p>
      <div className="roadmap-grid">
        {roadmapItems.map((item, index) => (
          <article className="card roadmap-card" key={item.title}>
            <div className="roadmap-card-top"><span className="section-kicker">{String(index + 1).padStart(2, '0')}</span><span className={'roadmap-status ' + item.status.toLowerCase().replaceAll(' ', '-')}>
              {item.status}
            </span></div>
            <h2>{item.title}</h2>
            <p>{item.text}</p>
          </article>
        ))}
      </div>
      <p className="roadmap-source">Club photos are public images displayed alongside club names on the <a href="https://www.cbit.ac.in/campuslife_post/students-clubs/" target="_blank" rel="noreferrer">official CBIT Students’ Clubs page</a>. They are illustrative club photos, not official logo artwork.</p>
    </section>
  )
}
export function Directory() {
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(0)
  const { profile } = useAuth()
  const query = useQueryClient()
  const clubs = useClubs(search, category, page)
  const memberships = useQuery({
    queryKey: ['memberships'],
    queryFn: () => api<Membership[]>('/me/memberships'),
    enabled: profile?.role === 'STUDENT',
  })
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(input)
      setPage(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [input])
  const apply = useMutation({
    mutationFn: (id: string) => api('/clubs/' + id + '/membership', 'POST'),
    onSuccess: () => void query.invalidateQueries({ queryKey: ['memberships'] }),
  })
  const pageControls = (
    <div className="directory-pager" aria-label="Club directory pages">
      {page > 0 && (
        <Button
          outlined
          aria-label="Previous clubs page"
          disabled={clubs.isFetching}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
      )}
      <span>Page {page + 1} · {clubs.data?.length ?? 0} clubs on this page</span>
      {clubs.data?.length === 24 && (
        <Button
          outlined
          aria-label="Next clubs page"
          disabled={clubs.isFetching}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      )}
    </div>
  )
  return (
    <section className="wrap section club-directory">
      <h1>Club directory</h1>
      <p className="lede">Find the people and projects you want to be part of.</p>
      <p className="lede">
        Club names are drawn from the{' '}
        <a href="https://www.cbit.ac.in/campuslife_post/students-clubs/" target="_blank" rel="noreferrer">
          official CBIT students’ clubs directory
        </a>
        . A few names are normalized where the source page has obvious formatting errors.
      </p>
      <div className="actions filters">
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search clubs"
            placeholder="Search clubs"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setPage(0)
          }}
        >
          <option value="">All categories</option>
          <option>Technical</option>
          <option>Cultural</option>
          <option>Social service</option>
          <option>Literature</option>
          <option>Lifestyle</option>
          <option>Wellness</option>
          <option>Sports</option>
          <option>Professional chapter</option>
        </select>
      </div>
      {apply.isSuccess && (
        <p className="state" role="status">
          Application saved. Check your dashboard for its status.
        </p>
      )}
      {apply.error && (
        <p role="alert" className="error">
          {apply.error.message}
        </p>
      )}
      <State loading={clubs.isPending} error={clubs.error} empty={!clubs.data?.length}>
        {pageControls}
        <div className="cards club-grid">
          {clubs.data?.map((c) => (
            <ClubCard key={c.id} club={c}>
              {profile?.role === 'STUDENT' ? (
                <MembershipAction
                  membership={memberships.data?.find((item) => item.clubId === c.id)}
                  pending={apply.isPending}
                  apply={() => apply.mutate(c.id)}
                />
              ) : (
                !profile && (
                  <Button outlined asChild>
                    <Link to="/login?next=/clubs">Sign in to join</Link>
                  </Button>
                )
              )}
            </ClubCard>
          ))}
        </div>
        {pageControls}
      </State>
    </section>
  )
}
function MembershipAction({
  membership,
  pending,
  apply,
}: {
  membership?: Membership
  pending: boolean
  apply: () => void
}) {
  if (membership) {
    const label =
      membership.status === 'JOINED'
        ? 'Member'
        : membership.status === 'PENDING'
          ? 'Application pending'
          : 'View application status'
    return <Link to="/dashboard">{label}</Link>
  }
  return (
    <Button outlined disabled={pending} onClick={apply}>
      Apply to join
    </Button>
  )
}

export function Events() {
  const { profile } = useAuth()
  const { hash } = useLocation()
  const query = useQueryClient()
  const events = useEvents()
  const [search, setSearch] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const bookings = useQuery({
    queryKey: ['bookings'],
    queryFn: () => api<Booking[]>('/me/registrations'),
    enabled: profile?.role === 'STUDENT',
  })
  useEffect(() => {
    const selected = hash.slice(1)
    if (!/^event-[0-9a-f-]{36}$/i.test(selected) || !events.isSuccess) return
    const card = document.getElementById(selected)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'center' })
  }, [hash, events.isSuccess])
  const register = useMutation({
    mutationFn: (id: string) => api<Booking>('/events/' + id + '/registration', 'POST'),
    onSuccess: (booking) => {
      const event = events.data?.find((item) => item.id === booking.eventId)
      if (event)
        query.setQueryData<Booking[]>(['bookings'], (current) => [
          ...(current ?? []).filter((item) => item.eventId !== booking.eventId),
          { ...booking, title: event.title, startsAt: event.startsAt },
        ])
      void query.invalidateQueries({ queryKey: ['bookings'] })
    },
  })
  const term = search.trim().toLocaleLowerCase()
  const visible = events.data?.filter(
    (event) =>
      [event.title, event.clubName, event.category, event.venue]
        .join(' ')
        .toLocaleLowerCase()
        .includes(term) &&
      (!openOnly || Date.parse(event.deadline) > Date.now()),
  )
  return (
    <section className="wrap section">
      <h1>Campus events</h1>
      <p className="lede">Find a workshop, meetup, or campus gathering and save your spot.</p>
      <div className="actions filters event-filters">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input
            aria-label="Search events"
            placeholder="Search events, clubs, or venues"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          <input
            className="inline-check"
            type="checkbox"
            checked={openOnly}
            onChange={(event) => setOpenOnly(event.target.checked)}
          />{' '}
          Open for registration
        </label>
      </div>
      {register.data && (
        <p className="state" role="status">
          {register.data.status === 'WAITLISTED'
            ? 'You joined the waitlist. We’ll notify you if a spot opens.'
            : 'Your spot is confirmed.'}{' '}
          <Link to="/dashboard">View my registrations</Link>
        </p>
      )}
      <State loading={events.isPending} error={events.error}>
        {!visible?.length ? (
          <p className="state">
            {events.data?.length
              ? 'No events match your filters.'
              : term
                ? 'No upcoming events match your search.'
                : 'No upcoming events have been posted yet.'}
          </p>
        ) : (
          <div className="cards">
            {visible.map((event) => {
              const closed = Date.parse(event.deadline) <= Date.now()
              const booking = bookings.data?.find((item) => item.eventId === event.id)
              return (
                <EventCard key={event.id} event={event}>
                  <small>Registration closes {time(event.deadline)}</small>
                  <div className="actions event-actions">
                    {booking?.status === 'REGISTERED' || booking?.status === 'WAITLISTED' ? (
                      <Link to="/dashboard">
                        {booking.status === 'REGISTERED' ? 'Registered' : 'On the waitlist'} · View my
                        registration
                      </Link>
                    ) : closed ? (
                      <span className="tag">Registration closed</span>
                    ) : profile?.role === 'STUDENT' ? (
                      <Button disabled={register.isPending} onClick={() => register.mutate(event.id)}>
                        {register.isPending && register.variables === event.id
                          ? 'Registering…'
                          : 'Register for this event'}
                      </Button>
                    ) : (
                      !profile && (
                        <Button outlined asChild>
                          <Link to={'/login?next=' + encodeURIComponent('/events#event-' + event.id)}>
                            Sign in to register
                          </Link>
                        </Button>
                      )
                    )}
                  </div>
                  {register.error && register.variables === event.id && (
                    <p className="error" role="alert">
                      {register.error.message}
                    </p>
                  )}
                </EventCard>
              )
            })}
          </div>
        )}
      </State>
    </section>
  )
}
