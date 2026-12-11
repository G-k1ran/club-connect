import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, pretty, type Club } from './api'
import { Button, State, useAuth } from './ui'
import { Attachment, ClubLogo } from './attachments'

type Request = {
  id: string
  title: string
  category: string
  amount: number
  status: string
  decisionNote?: string
  spent: number
}
type Report = { allocation: number; remaining: number; spent: number; requests: Request[] }
const money = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount)

export function Finance() {
  const { profile } = useAuth()
  const [selected, setSelected] = useState('')
  const [year, setYear] = useState(new Date().getFullYear())
  const clubs = useQuery({
    queryKey: ['managed-clubs'],
    queryFn: () => api<Club[]>('/management/clubs'),
    enabled: profile?.role !== 'STUDENT',
  })
  if (profile?.role === 'STUDENT')
    return (
      <p role="alert" className="error">
        Management access is required.
      </p>
    )
  const id = selected || clubs.data?.[0]?.id
  const selectedClub = clubs.data?.find((club) => club.id === id)
  return (
    <>
      <h1>Club budgets</h1>
      <p className="lede">Track annual allocations, approvals, and actual expenses.</p>
      <State loading={clubs.isPending} error={clubs.error} empty={!clubs.data?.length}>
        <div className="actions filters">
          <label>
            Club{' '}
            <select value={id ?? ''} onChange={(event) => setSelected(event.target.value)}>
              {clubs.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Year{' '}
            <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {Array.from({ length: 8 }, (_, i) => new Date().getFullYear() - 4 + i).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        </div>
        {id && <Ledger key={id + year} id={id} name={selectedClub?.name ?? 'Club'} year={year} />}
      </State>
    </>
  )
}
function Ledger({ id, name, year }: { id: string; name: string; year: number }) {
  const { profile } = useAuth()
  const client = useQueryClient()
  const path = '/management/clubs/' + id + '/finance'
  const report = useQuery({
    queryKey: ['ledger', id, year],
    queryFn: () => api<Report>(path + '?year=' + year),
  })
  const save = useMutation({
    mutationFn: ({ endpoint, method, body }: { endpoint: string; method: string; body: unknown }) =>
      api(path + endpoint, method, body),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ledger', id, year] }),
  })
  const csv = useMutation({
    mutationFn: async () => {
      const file = await api<Blob>(path + '/csv?year=' + year)
      const url = URL.createObjectURL(file)
      const a = document.createElement('a')
      a.href = url
      a.download = 'club-budget-' + year + '.csv'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
  })
  return (
    <section className="card manage">
      <div className="section-head">
        <div className="club-name-line">
          <ClubLogo clubId={id} name={name} size={42} />
          <h2>
            {name} · {year} budget
          </h2>
        </div>
        <Button outlined disabled={csv.isPending} onClick={() => csv.mutate()}>
          Export CSV
        </Button>
      </div>
      {save.error && (
        <p className="error" role="alert">
          {save.error.message}
        </p>
      )}
      {csv.error && (
        <p className="error" role="alert">
          {csv.error.message}
        </p>
      )}
      <State loading={report.isPending} error={report.error}>
        {report.data && (
          <>
            <div className="actions">
              <span className="tag">Allocation {money(report.data.allocation)}</span>
              <span className="tag">Uncommitted {money(report.data.remaining)}</span>
              <span className="tag">Spent {money(report.data.spent)}</span>
            </div>
            {profile?.role === 'SUPER_ADMIN' && (
              <form
                className="draft"
                onSubmit={(e) => {
                  e.preventDefault()
                  save.mutate({
                    endpoint: '/allocation',
                    method: 'PUT',
                    body: { year, amount: new FormData(e.currentTarget).get('amount') },
                  })
                }}
              >
                <label>
                  Allocation (INR)
                  <input
                    type="number"
                    name="amount"
                    min="0"
                    step=".01"
                    defaultValue={report.data.allocation}
                    required
                  />
                </label>
                <Button disabled={save.isPending}>Set allocation</Button>
              </form>
            )}
            {profile?.role === 'CLUB_HEAD' && (
              <form
                className="draft"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  save.mutate(
                    {
                      endpoint: '/requests',
                      method: 'POST',
                      body: { ...Object.fromEntries(new FormData(form)), year },
                    },
                    { onSuccess: () => form.reset() },
                  )
                }}
              >
                <label>
                  Request title
                  <input name="title" maxLength={140} required />
                </label>
                <label>
                  Category
                  <input name="category" maxLength={60} required />
                </label>
                <label>
                  Amount (INR)
                  <input name="amount" type="number" min=".01" step=".01" required />
                </label>
                <Button disabled={save.isPending}>Submit request</Button>
              </form>
            )}
            {report.data.requests.map((row) => (
              <article className="card manage" key={row.id}>
                <div className="section-head">
                  <h3>{row.title}</h3>
                  <span className="tag">{pretty(row.status)}</span>
                </div>
                <p>
                  {row.category} · Requested {money(row.amount)} · Spent {money(row.spent)}
                </p>
                {row.decisionNote && <p>{row.decisionNote}</p>}
                {row.status === 'APPROVED' && (
                  <Attachment
                    kind="RECEIPT"
                    target={row.id}
                    label="receipt"
                    upload={profile?.role === 'CLUB_HEAD'}
                  />
                )}
                {profile?.role === 'FACULTY_COORDINATOR' && row.status === 'PENDING' && (
                  <form
                    className="draft"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const d = new FormData(e.currentTarget)
                      save.mutate({
                        endpoint: '/requests/' + row.id + '/decision',
                        method: 'POST',
                        body: { approve: d.get('decision') === 'approve', note: d.get('note') },
                      })
                    }}
                  >
                    <label>
                      Decision
                      <select name="decision">
                        <option value="approve">Approve</option>
                        <option value="reject">Reject</option>
                      </select>
                    </label>
                    <label>
                      Reason
                      <input name="note" maxLength={500} />
                    </label>
                    <Button disabled={save.isPending}>Save decision</Button>
                  </form>
                )}
                {profile?.role === 'CLUB_HEAD' && row.status === 'APPROVED' && (
                  <form
                    className="draft"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const form = e.currentTarget
                      save.mutate(
                        {
                          endpoint: '/requests/' + row.id + '/expenses',
                          method: 'POST',
                          body: Object.fromEntries(new FormData(form)),
                        },
                        { onSuccess: () => form.reset() },
                      )
                    }}
                  >
                    <label>
                      Expense (INR)
                      <input name="amount" type="number" step=".01" min=".01" required />
                    </label>
                    <label>
                      Description
                      <input name="description" maxLength={500} required />
                    </label>
                    <label>
                      Spent on
                      <input name="spentOn" type="date" required />
                    </label>
                    <Button disabled={save.isPending}>Record expense</Button>
                  </form>
                )}
              </article>
            ))}
            {report.data.requests.length === 0 && <p>No budget requests for this year.</p>}
          </>
        )}
      </State>
    </section>
  )
}
