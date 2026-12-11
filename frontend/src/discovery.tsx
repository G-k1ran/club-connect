import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { api, institution } from './api'
import { Button, State } from './ui'
import { ClubLogo } from './attachments'

type Result = {
  id: string
  clubId: string
  kind: 'club' | 'event'
  title: string
  category: string
  description: string
}
type Recommendation = { item: Result; reason: string; score: number }
type Answer = { answer: string; mode: string; sources: Result[] }

function Results({ items }: { items: Result[] }) {
  return (
    <div className="cards">
      {items.map((item) => (
        <article className="card" key={item.id}>
          <div className="club-name-line">
            <ClubLogo clubId={item.clubId} name={item.title} size={46} />
            <div>
              <span className="tag">{item.category}</span>
              <h3>{item.title}</h3>
            </div>
          </div>
          <p>{item.description}</p>
          <Link to={item.kind === 'club' ? '/clubs' : '/events'}>
            {item.kind === 'club' ? 'View club directory' : 'View campus events'} →
          </Link>
        </article>
      ))}
    </div>
  )
}
export function SearchPage() {
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(input.trim())
      setPage(0)
    }, 280)
    return () => clearTimeout(timer)
  }, [input])
  const results = useQuery({
    queryKey: ['global-search', q, type, page],
    queryFn: ({ signal }) =>
      api<Result[]>(
        '/public/' + institution + '/search?' + new URLSearchParams({ q, type, page: String(page) }),
        'GET',
        undefined,
        signal,
      ),
    enabled: !!q,
  })
  return (
    <section className="wrap section">
      <h1>Search campus</h1>
      <p className="lede">Search public club and event listings.</p>
      <div className="actions filters">
        <label className="search">
          <Search size={18} />
          <input
            value={input}
            maxLength={160}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search by title or topic"
            aria-label="Search campus"
          />
        </label>
        <select
          value={type}
          aria-label="Result type"
          onChange={(event) => {
            setType(event.target.value)
            setPage(0)
          }}
        >
          <option value="all">All results</option>
          <option value="club">Clubs</option>
          <option value="event">Events</option>
        </select>
      </div>
      {q && (
        <State loading={results.isPending} error={results.error} empty={!results.data?.length}>
          <Results items={results.data ?? []} />
        </State>
      )}
      <div className="actions filters">
        {page > 0 && (
          <Button outlined onClick={() => setPage(page - 1)}>
            Previous
          </Button>
        )}
        {results.data?.length === 24 && (
          <Button outlined onClick={() => setPage(page + 1)}>
            Next
          </Button>
        )}
      </div>
    </section>
  )
}
export function Recommendations() {
  const results = useQuery({
    queryKey: ['recommendations'],
    queryFn: () => api<Recommendation[]>('/me/recommendations'),
  })
  return (
    <section className="card manage">
      <div className="section-head">
        <h2>Recommended for you</h2>
        <Link to="/dashboard/profile">Update interests</Link>
      </div>
      <State loading={results.isPending} error={results.error} empty={!results.data?.length}>
        {results.data?.map(({ item, reason }) => (
          <div className="row" key={item.id}>
            <div>
              <strong>{item.title}</strong>
              <small>{reason}</small>
            </div>
            <Link to={item.kind === 'club' ? '/clubs' : '/events'}>
              {item.kind === 'club' ? 'Browse clubs' : 'Browse events'}
            </Link>
          </div>
        ))}
      </State>
    </section>
  )
}
export function Assistant() {
  const [question, setQuestion] = useState('')
  const ask = useMutation({ mutationFn: () => api<Answer>('/assistant', 'POST', { question }) })
  return (
    <>
      <h1>Campus assistant</h1>
      <p className="lede">Ask about club membership, upcoming events, or certificates.</p>
      <form
        className="card checkin"
        onSubmit={(event) => {
          event.preventDefault()
          ask.mutate()
        }}
      >
        <label>
          Your question
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={350}
            required
            placeholder="Which technical clubs can I join?"
          />
        </label>
        <Button disabled={ask.isPending || !question.trim()}>
          {ask.isPending ? 'Searching…' : 'Ask the assistant'}
        </Button>
        {ask.error && (
          <p className="error" role="alert">
            {ask.error.message}
          </p>
        )}
      </form>
      {ask.data && (
        <section className="card manage">
          <span className="tag">
            {ask.data.mode === 'configured-model'
              ? 'Local model with campus sources'
              : ask.data.mode === 'platform-guide'
                ? 'Platform guide'
                : 'Campus search'}
          </span>
          <p>{ask.data.answer}</p>
          {!!ask.data.sources.length && <Results items={ask.data.sources} />}
        </section>
      )}
    </>
  )
}
