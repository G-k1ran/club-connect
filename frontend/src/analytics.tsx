import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, type Club } from './api'
import { State, useAuth } from './ui'

type Week = { week: string; events: number; registrations: number; attendance: number }
type Report = { events: number; registrations: number; attendance: number; weeks: Week[] }
type Points = { week: string; points: number }
export function Analytics() {
  const { profile } = useAuth()
  const student = profile?.role === 'STUDENT'
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [club, setClub] = useState('')
  const filters = new URLSearchParams()
  if (from) filters.set('from', from)
  if (to) filters.set('to', to)
  if (club) filters.set('club', club)
  const management = useQuery({
    queryKey: ['analytics', from, to, club],
    queryFn: () => api<Report>('/analytics/management?' + filters),
    enabled: !student,
  })
  const points = useQuery({
    queryKey: ['points-analytics', from, to],
    queryFn: () => api<Points[]>('/analytics/student?' + filters),
    enabled: student,
  })
  const clubs = useQuery({
    queryKey: ['managed-clubs'],
    queryFn: () => api<Club[]>('/management/clubs'),
    enabled: !student,
  })
  const series = student ? points.data : management.data?.weeks
  const chartSeries = series?.map((row) => ({
    week: row.week,
    points: 'points' in row ? row.points : undefined,
    registrations: 'registrations' in row ? row.registrations : undefined,
    attendance: 'attendance' in row ? row.attendance : undefined,
  }))
  const fetching = student ? points.isPending : management.isPending
  const error = student ? points.error : management.error
  return (
    <>
      <h1>{student ? 'My participation analytics' : 'Campus engagement analytics'}</h1>
      <p className="lede">Browse activity by date range.</p>
      <div className="actions filters">
        <label>
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Through
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        {!student && (
          <label>
            Club{' '}
            <select value={club} onChange={(e) => setClub(e.target.value)}>
              <option value="">All assigned clubs</option>
              {clubs.data?.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {management.data && (
        <div className="actions filters">
          <span className="tag">{management.data.events} events</span>
          <span className="tag">{management.data.registrations} registrations</span>
          <span className="tag">{management.data.attendance} check-ins</span>
        </div>
      )}
      <State loading={fetching} error={error} empty={!series?.length}>
        <section className="card">
          <h2>{student ? 'Weekly points' : 'Weekly registrations and attendance'}</h2>
          <div style={{ height: 300, marginTop: 18 }}>
            <ResponsiveContainer>
              <BarChart data={chartSeries}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="week" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                {student ? (
                  <Bar dataKey="points" name="Activity points" fill="#3863d5" />
                ) : (
                  <>
                    <Bar dataKey="registrations" name="Registrations" fill="#3863d5" />
                    <Bar dataKey="attendance" name="Verified attendance" fill="#128678" />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="analytics-table">
            <caption>Values shown in the chart</caption>
            <thead>
              <tr>
                <th>Week beginning</th>
                {student ? (
                  <th>Activity points</th>
                ) : (
                  <>
                    <th>Registrations</th>
                    <th>Attendance</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {series?.map((row) => (
                <tr key={row.week}>
                  <td>{row.week}</td>
                  {'points' in row ? (
                    <td>{row.points}</td>
                  ) : (
                    <>
                      <td>{row.registrations}</td>
                      <td>{row.attendance}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </State>
    </>
  )
}
