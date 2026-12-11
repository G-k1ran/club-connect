import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, institution, pretty, time, type Club } from './api'
import { Button, State, useAuth } from './ui'
import { Attachment, ClubLogo } from './attachments'
type Opening = {
  id: string
  clubId: string
  clubName: string
  title: string
  description: string
  skills: string
  eligibility: string
  questions: string
  vacancies: number
  deadline: string
}
type Application = {
  id: string
  title: string
  status: string
  interviewAt?: string
  interviewLocation?: string
}
type Review = {
  id: string
  displayName: string
  answers: string
  status: string
  reviewNote?: string
  interviewAt?: string
  interviewLocation?: string
}

export function Recruitment() {
  const { profile } = useAuth()
  const openings = useQuery({
    queryKey: ['recruitment'],
    queryFn: () => api<Opening[]>('/public/' + institution + '/recruitment'),
  })
  return (
    <section className="wrap section">
      <h1>Club recruitment</h1>
      <p className="lede">Apply for current opportunities with campus clubs.</p>
      <State loading={openings.isPending} error={openings.error} empty={!openings.data?.length}>
        <div className="cards">
          {openings.data?.map((o) => (
            <Opportunity key={o.id} opening={o} student={profile?.role === 'STUDENT'} guest={!profile} />
          ))}
        </div>
      </State>
    </section>
  )
}
function Opportunity({
  opening: o,
  student,
  guest,
}: {
  opening: Opening
  student: boolean
  guest: boolean
}) {
  const [open, setOpen] = useState(false)
  const client = useQueryClient()
  const submit = useMutation({
    mutationFn: (answers: string) => api('/recruitment/' + o.id + '/applications', 'POST', { answers }),
    onSuccess: () => {
      setOpen(false)
      void client.invalidateQueries({ queryKey: ['my-recruitment'] })
    },
  })
  return (
    <article className="card">
      <div className="club-name-line">
        <ClubLogo clubId={o.clubId} name={o.clubName} size={44} />
        <span className="tag">{o.clubName}</span>
      </div>
      <h3>{o.title}</h3>
      <p>{o.description}</p>
      {o.skills && <p>Skills: {o.skills}</p>}
      {o.eligibility && <p>Eligibility: {o.eligibility}</p>}
      <small>
        {o.vacancies} vacancies · Apply by {time(o.deadline)}
      </small>
      {submit.isSuccess ? (
        <p role="status">Application sent.</p>
      ) : student ? (
        <Button outlined onClick={() => setOpen(!open)}>
          {open ? 'Close application' : 'Apply'}
        </Button>
      ) : (
        guest && (
          <Button outlined asChild>
            <Link to="/login">Sign in to apply</Link>
          </Button>
        )
      )}
      {open && (
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            submit.mutate(String(new FormData(event.currentTarget).get('answers')))
          }}
        >
          <label>
            {o.questions || 'Tell the club why you want to join.'}
            <textarea name="answers" required maxLength={4000} />
          </label>
          <Button disabled={submit.isPending}>Submit application</Button>
        </form>
      )}
      {submit.error && (
        <p className="error" role="alert">
          {submit.error.message}
        </p>
      )}
    </article>
  )
}
export function RecruitmentWorkspace() {
  const { profile } = useAuth()
  return (
    <>
      <h1>Recruitment</h1>
      <p className="lede">Manage club recruitment and track applications.</p>
      {profile?.role === 'CLUB_HEAD' ? (
        <Manager />
      ) : profile?.role === 'STUDENT' ? (
        <MyApplications />
      ) : (
        <p>This workspace is available for students and club heads.</p>
      )}
    </>
  )
}
function MyApplications() {
  const client = useQueryClient()
  const rows = useQuery({
    queryKey: ['my-recruitment'],
    queryFn: () => api<Application[]>('/me/recruitment'),
  })
  const withdraw = useMutation({
    mutationFn: (id: string) => api('/me/recruitment/' + id + '/withdraw', 'POST'),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['my-recruitment'] }),
  })
  return (
    <>
      <Button outlined asChild>
        <Link to="/recruitment">Browse opportunities</Link>
      </Button>
      {withdraw.error && (
        <p className="error" role="alert">
          {withdraw.error.message}
        </p>
      )}
      <State loading={rows.isPending} error={rows.error} empty={!rows.data?.length}>
        <div className="card manage">
          {rows.data?.map((row) => (
            <div className="row" key={row.id}>
              <div>
                <strong>{row.title}</strong>
                <small>{pretty(row.status)}</small>
                {row.interviewAt && (
                  <small>
                    {time(row.interviewAt)} · {row.interviewLocation}
                  </small>
                )}
                <Attachment kind="RESUME" target={row.id} label="resume" upload />
              </div>
              {['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED'].includes(row.status) && (
                <Button
                  outlined
                  disabled={withdraw.isPending}
                  onClick={() => {
                    if (confirm('Withdraw this application?')) withdraw.mutate(row.id)
                  }}
                >
                  Withdraw
                </Button>
              )}
            </div>
          ))}
        </div>
      </State>
    </>
  )
}
function Manager() {
  const client = useQueryClient()
  const openings = useQuery({
    queryKey: ['managed-recruitment'],
    queryFn: () => api<Opening[]>('/management/recruitment'),
  })
  const clubs = useQuery({ queryKey: ['managed-clubs'], queryFn: () => api<Club[]>('/management/clubs') })
  const publish = useMutation({
    mutationFn: (body: unknown) => api('/management/recruitment', 'POST', body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['managed-recruitment'] })
      void client.invalidateQueries({ queryKey: ['recruitment'] })
    },
  })
  const [selected, setSelected] = useState<Opening>()
  return (
    <>
      <section className="card manage">
        <h2>Publish a role</h2>
        {clubs.error && (
          <p className="error" role="alert">
            {clubs.error.message}
          </p>
        )}
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const d = new FormData(form)
            publish.mutate(
              {
                ...Object.fromEntries(d),
                vacancies: Number(d.get('vacancies')),
                deadline: String(d.get('deadline')) + ':00+05:30',
              },
              { onSuccess: () => form.reset() },
            )
          }}
        >
          <label>
            Club
            <select name="clubId" required>
              {clubs.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Role name
            <input name="title" maxLength={120} required />
          </label>
          <label>
            Role description
            <textarea name="description" maxLength={3000} required />
          </label>
          <label>
            Skills
            <input name="skills" maxLength={500} />
          </label>
          <label>
            Eligibility
            <input name="eligibility" maxLength={500} />
          </label>
          <label>
            Application questions
            <textarea name="questions" maxLength={1500} />
          </label>
          <label>
            Vacancies
            <input type="number" name="vacancies" min={1} max={500} required />
          </label>
          <label>
            Deadline (IST)
            <input type="datetime-local" name="deadline" required />
          </label>
          <Button disabled={publish.isPending || !clubs.data?.length}>Publish role</Button>
        </form>
        {publish.error && (
          <p className="error" role="alert">
            {publish.error.message}
          </p>
        )}
        {publish.isSuccess && <p role="status">Role published.</p>}
      </section>
      <section className="card manage">
        <h2>Published roles</h2>
        <State loading={openings.isPending} error={openings.error} empty={!openings.data?.length}>
          {openings.data?.map((row) => (
            <div className="row" key={row.id}>
              <div>
                <strong>{row.title}</strong>
                <small>
                  {row.clubName} · {time(row.deadline)}
                </small>
              </div>
              <Button outlined onClick={() => setSelected(row)}>
                Review applicants
              </Button>
            </div>
          ))}
        </State>
      </section>
      {selected && <Reviews key={selected.id} opening={selected} />}
    </>
  )
}
function Reviews({ opening }: { opening: Opening }) {
  const client = useQueryClient()
  const path = '/management/recruitment/' + opening.id + '/applications'
  const rows = useQuery({
    queryKey: ['recruitment-reviews', opening.id],
    queryFn: () => api<Review[]>(path),
  })
  const decide = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) =>
      api(path + '/' + id + '/decision', 'POST', body),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['recruitment-reviews', opening.id] }),
  })
  const actions: Record<string, string[]> = {
    SUBMITTED: ['UNDER_REVIEW', 'REJECTED'],
    UNDER_REVIEW: ['SHORTLISTED', 'REJECTED'],
    SHORTLISTED: ['INTERVIEW_SCHEDULED', 'SELECTED', 'REJECTED'],
    INTERVIEW_SCHEDULED: ['INTERVIEW_SCHEDULED', 'SELECTED', 'REJECTED'],
  }
  return (
    <section className="card manage">
      <h2>{opening.title} applicants</h2>
      {decide.error && (
        <p className="error" role="alert">
          {decide.error.message}
        </p>
      )}
      <State loading={rows.isPending} error={rows.error} empty={!rows.data?.length}>
        {rows.data?.map((row) => (
          <article className="card manage" key={row.id + row.status}>
            <h3>{row.displayName}</h3>
            <Attachment kind="RESUME" target={row.id} label="resume" />
            <small>{pretty(row.status)}</small>
            <p>{row.answers}</p>
            {row.reviewNote && <p>Reviewer note: {row.reviewNote}</p>}
            {row.interviewAt && (
              <p>
                {time(row.interviewAt)} · {row.interviewLocation}
              </p>
            )}
            {actions[row.status] && (
              <form
                className="draft"
                onSubmit={(event) => {
                  event.preventDefault()
                  const data = new FormData(event.currentTarget)
                  decide.mutate({
                    id: row.id,
                    body: {
                      status: data.get('status'),
                      note: data.get('note'),
                      interviewAt: data.get('interviewAt')
                        ? String(data.get('interviewAt')) + ':00+05:30'
                        : null,
                      interviewLocation: data.get('interviewLocation'),
                    },
                  })
                }}
              >
                <label>
                  Decision
                  <select name="status">
                    {actions[row.status].map((s) => (
                      <option value={s} key={s}>
                        {pretty(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Private review note
                  <textarea name="note" maxLength={1500} />
                </label>
                {actions[row.status].includes('INTERVIEW_SCHEDULED') && (
                  <>
                    <label>
                      Interview time (IST)
                      <input type="datetime-local" name="interviewAt" />
                    </label>
                    <label>
                      Interview location
                      <input name="interviewLocation" maxLength={200} />
                    </label>
                  </>
                )}
                <Button disabled={decide.isPending}>Save decision</Button>
              </form>
            )}
          </article>
        ))}
      </State>
    </section>
  )
}
