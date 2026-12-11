import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, time } from './api'
import { Button, State, useAuth } from './ui'
import { Avatar, ClubLogo } from './attachments'

type Post = {
  id: string
  clubId: string
  title: string
  body: string
  author: string
  authorId: string
  pinned: boolean
  publicVisible: boolean
  createdAt: string
  reactions: number
}
type Comment = { id: string; body: string; author: string; authorId: string; createdAt: string }
type Access = { canPost: boolean; canModerate: boolean }

export function Discussions() {
  const id = useParams().club ?? ''
  const { profile, ready } = useAuth()
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<Post>()
  const client = useQueryClient()
  const path = '/clubs/' + encodeURIComponent(id) + '/discussions'
  const access = useQuery({
    queryKey: ['discussion-access', id],
    queryFn: () => api<Access>(path + '/access'),
    enabled: !!profile,
  })
  const posts = useQuery({
    queryKey: ['discussions', id, filter],
    queryFn: () => api<Post[]>(path + '?' + new URLSearchParams({ search: filter })),
    enabled: !!profile,
  })
  const posted = () => {
    void client.invalidateQueries({ queryKey: ['discussions', id] })
    setEditing(undefined)
  }
  return (
    <section className="wrap section">
      <h1 className="club-name-line">
        <ClubLogo clubId={id} name="Club discussions" size={52} />
        Club discussions
      </h1>
      <p className="lede">Talk with members and follow club announcements.</p>
      {!ready ? (
        <p>Restoring your session…</p>
      ) : !profile ? (
        <Button asChild>
          <Link to="/login">Sign in to view discussions</Link>
        </Button>
      ) : (
        <>
          <label className="search filters">
            <input
              aria-label="Search discussions"
              placeholder="Search discussions"
              value={filter}
              maxLength={120}
              onChange={(event) => setFilter(event.target.value)}
            />
          </label>
          {access.error && (
            <p className="error" role="alert">
              {access.error.message}
            </p>
          )}
          {access.data?.canPost && (
            <PostForm
              key={editing?.id ?? 'new'}
              path={path}
              existing={editing}
              moderator={access.data.canModerate}
              done={posted}
              cancel={() => setEditing(undefined)}
            />
          )}
          <State loading={posts.isPending} error={posts.error} empty={!posts.data?.length}>
            {posts.data?.map((item) => (
              <DiscussionPost
                key={item.id}
                post={item}
                user={profile.id}
                access={access.data}
                refresh={posted}
                edit={() => setEditing(item)}
              />
            ))}
          </State>
        </>
      )}
    </section>
  )
}

function PostForm({
  path,
  existing,
  moderator,
  done,
  cancel,
}: {
  path: string
  existing?: Post
  moderator: boolean
  done: () => void
  cancel: () => void
}) {
  const save = useMutation({
    mutationFn: (body: unknown) =>
      api(existing ? '/discussions/' + existing.id + '/post' : path, existing ? 'PUT' : 'POST', body),
    onSuccess: done,
  })
  return (
    <form
      className="card draft manage"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const data = new FormData(form)
        save.mutate(
          {
            title: data.get('title'),
            body: data.get('body'),
            publicVisible: data.get('publicVisible') === 'on',
          },
          {
            onSuccess: () => {
              if (!existing) form.reset()
            },
          },
        )
      }}
    >
      <label>
        Title
        <input name="title" defaultValue={existing?.title} required maxLength={140} />
      </label>
      <label>
        Message
        <textarea name="body" defaultValue={existing?.body} required maxLength={4000} />
      </label>
      {moderator && (
        <label>
          <span>
            <input
              className="inline-check"
              name="publicVisible"
              type="checkbox"
              defaultChecked={existing?.publicVisible}
            />{' '}
            Visible to all signed-in campus users
          </span>
        </label>
      )}
      <div className="actions">
        <Button disabled={save.isPending}>{existing ? 'Save changes' : 'Create post'}</Button>
        {existing && (
          <Button outlined type="button" onClick={cancel}>
            Cancel
          </Button>
        )}
      </div>
      {save.error && (
        <p className="error" role="alert">
          {save.error.message}
        </p>
      )}
    </form>
  )
}

function DiscussionPost({
  post,
  user,
  access,
  refresh,
  edit,
}: {
  post: Post
  user: string
  access?: Access
  refresh: () => void
  edit: () => void
}) {
  const path = '/discussions/' + post.id
  const [expanded, setExpanded] = useState(false)
  const [report, setReport] = useState(false)
  const client = useQueryClient()
  const comments = useQuery({
    queryKey: ['comments', post.id],
    queryFn: () => api<Comment[]>(path + '/comments'),
    enabled: expanded,
  })
  const action = useMutation({
    mutationFn: ({ suffix, method, body }: { suffix: string; method: string; body?: unknown }) =>
      api(path + suffix, method, body),
    onSuccess: (_value, args) => {
      if (args.suffix === '/reports') setReport(false)
      refresh()
      void client.invalidateQueries({ queryKey: ['comments', post.id] })
    },
  })
  return (
    <article className="card manage">
      <div className="section-head">
        <h2>{post.title}</h2>
        {post.pinned && <span className="tag">Pinned</span>}
      </div>
      <div className="author-line">
        <Avatar accountId={post.authorId} name={post.author} size={30} />
        <small>
          {post.author} · {time(post.createdAt)} · {post.publicVisible ? 'Campus' : 'Club only'}
        </small>
      </div>
      <p>{post.body}</p>
      <div className="actions">
        <Button outlined onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Hide replies' : 'View replies'}
        </Button>
        <Button
          outlined
          disabled={action.isPending}
          onClick={() => action.mutate({ suffix: '/reaction', method: 'PUT', body: { active: true } })}
        >
          Like ({post.reactions})
        </Button>
        <Button
          outlined
          disabled={action.isPending}
          onClick={() => action.mutate({ suffix: '/reaction', method: 'PUT', body: { active: false } })}
        >
          Remove my like
        </Button>
        <Button outlined onClick={() => setReport(!report)}>
          {report ? 'Cancel report' : 'Report'}
        </Button>
        {post.authorId === user && (
          <Button outlined onClick={edit}>
            Edit
          </Button>
        )}
        {access?.canModerate && (
          <Button
            outlined
            disabled={action.isPending}
            onClick={() => action.mutate({ suffix: '/pin', method: 'PUT', body: { active: !post.pinned } })}
          >
            {post.pinned ? 'Unpin' : 'Pin post'}
          </Button>
        )}
        {(post.authorId === user || access?.canModerate) && (
          <Button
            outlined
            disabled={action.isPending}
            onClick={() => {
              if (confirm('Remove this discussion?')) action.mutate({ suffix: '/post', method: 'DELETE' })
            }}
          >
            Remove post
          </Button>
        )}
      </div>
      {action.error && (
        <p className="error" role="alert">
          {action.error.message}
        </p>
      )}
      {action.isSuccess && action.variables.suffix === '/reports' && <p role="status">Report sent.</p>}
      {report && (
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            action.mutate({
              suffix: '/reports',
              method: 'POST',
              body: { reason: new FormData(event.currentTarget).get('reason') },
            })
          }}
        >
          <label>
            Reason
            <input name="reason" maxLength={500} required />
          </label>
          <Button disabled={action.isPending}>Send report</Button>
        </form>
      )}
      {expanded && (
        <section>
          <State loading={comments.isPending} error={comments.error} empty={!comments.data?.length}>
            {comments.data?.map((c) => (
              <div className="row" key={c.id}>
                <div className="author-line">
                  <Avatar accountId={c.authorId} name={c.author} size={30} />
                  <div>
                    <strong>{c.author}</strong>
                    <p>{c.body}</p>
                  </div>
                </div>
                <small>{time(c.createdAt)}</small>
              </div>
            ))}
          </State>
          {access?.canPost && (
            <form
              className="draft"
              onSubmit={(event) => {
                event.preventDefault()
                const form = event.currentTarget
                action.mutate(
                  { suffix: '/comments', method: 'POST', body: { body: new FormData(form).get('body') } },
                  { onSuccess: () => form.reset() },
                )
              }}
            >
              <label>
                Reply
                <input name="body" required maxLength={2000} />
              </label>
              <Button disabled={action.isPending}>Post reply</Button>
            </form>
          )}
        </section>
      )}
    </article>
  )
}

export function FeedbackForm({ eventId }: { eventId: string }) {
  const [show, setShow] = useState(false)
  const feedback = useMutation({
    mutationFn: (body: unknown) => api('/events/' + eventId + '/feedback', 'PUT', body),
  })
  return (
    <div>
      <Button outlined onClick={() => setShow(!show)}>
        {show ? 'Close feedback' : 'Rate event'}
      </Button>
      {show && (
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            feedback.mutate({
              rating: Number(form.get('rating')),
              organization: Number(form.get('organization')),
              quality: Number(form.get('quality')),
              venue: Number(form.get('venue')),
              comment: form.get('comment'),
              suggestions: form.get('suggestions'),
              anonymous: form.get('anonymous') === 'on',
            })
          }}
        >
          {(
            [
              ['rating', 'Overall'],
              ['organization', 'Organization'],
              ['quality', 'Content quality'],
              ['venue', 'Venue'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <select name={key} defaultValue="5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Comments
            <textarea name="comment" maxLength={2000} />
          </label>
          <label>
            Suggestions
            <textarea name="suggestions" maxLength={2000} />
          </label>
          <label>
            <span>
              <input className="inline-check" name="anonymous" type="checkbox" defaultChecked /> Hide my
              name from club reports
            </span>
          </label>
          <Button disabled={feedback.isPending}>Save feedback</Button>
          {feedback.isSuccess && <p role="status">Feedback saved.</p>}
          {feedback.error && (
            <p className="error" role="alert">
              {feedback.error.message}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
type FeedbackReport = {
  statistics: { responses: number; average: number | null }
  distribution: { rating: number; total: number }[]
  comments: { rating: number; comment?: string; suggestions?: string; author?: string }[]
}
export function FeedbackSummary({ eventId }: { eventId: string }) {
  const [show, setShow] = useState(false)
  const report = useQuery({
    queryKey: ['feedback', eventId],
    queryFn: () => api<FeedbackReport>('/management/events/' + eventId + '/feedback'),
    enabled: show,
  })
  return (
    <div>
      <Button outlined onClick={() => setShow(!show)}>
        {show ? 'Hide feedback' : 'View feedback'}
      </Button>
      {show && (
        <State loading={report.isPending} error={report.error} empty={!report.data?.statistics.responses}>
          <p>
            {report.data?.statistics.responses} responses · Average{' '}
            {report.data?.statistics.average?.toFixed(1)} / 5
          </p>
          <div className="actions">
            {report.data?.distribution.map((row) => (
              <span className="tag" key={row.rating}>
                {row.rating} stars: {row.total}
              </span>
            ))}
          </div>
          {report.data?.comments.map((row, index) => (
            <p key={index}>
              {row.author ?? 'Anonymous'} · {row.rating}/5 {row.comment} {row.suggestions}
            </p>
          ))}
        </State>
      )}
    </div>
  )
}
