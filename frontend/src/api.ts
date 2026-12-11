export type Role = 'STUDENT' | 'CLUB_HEAD' | 'FACULTY_COORDINATOR' | 'SUPER_ADMIN'
export type Profile = { id: string; displayName: string; email: string; role: Role }
export type Session = { accessToken: string; profile: Profile }
export type Club = { id: string; name: string; description: string; category: string; featured: boolean }
export type Event = {
  id: string
  clubId: string
  clubName: string
  title: string
  description: string
  category: string
  venue: string
  startsAt: string
  endsAt: string
  deadline: string
  capacity: number
  points: number
  certificate: boolean
  status: string
  decisionNote?: string
}
export type Booking = {
  eventId: string
  clubId?: string
  clubName?: string
  status: string
  title: string
  startsAt: string
  reason?: string
}
export type Membership = { clubId: string; name: string; status: string }
export type Application = { clubId: string; accountId: string; displayName: string; clubName: string }
export type Notice = { id: string; message: string; createdAt: string; readAt?: string }
export const institution = import.meta.env.VITE_INSTITUTION ?? 'demo'
let token: string | undefined
let pending: Promise<Session | null> | undefined
export function setToken(value?: string) {
  token = value
}
export function restore() {
  if (!pending)
    pending = fetch('/api/v1/auth/refresh', { method: 'POST', headers: { 'X-Club-Connect': '1' } })
      .then(async (r) => (r.ok ? ((await r.json()) as Session) : null))
      .then((session) => {
        token = session?.accessToken
        return session
      })
      .catch(() => null)
      .finally(() => {
        pending = undefined
      })
  return pending
}
export async function api<T = void>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const protectedPath =
    !path.startsWith('/public/') &&
    !path.startsWith('/attachments/public/') &&
    (!path.startsWith('/auth/') || /^\/auth\/(sessions|password|me)(\/|$)/.test(path))
  const request = () =>
    fetch('/api/v1' + path, {
      method,
      signal,
      headers: {
        'X-Club-Connect': '1',
        ...(body === undefined || body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(protectedPath && token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    })
  const original = token
  let r: Response
  try {
    r = await request()
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Could not connect to Club Connect. Check your connection and try again.')
  }
  if (r.status === 401 && protectedPath && (token !== original || (await restore()))) r = await request()
  if (!r.ok) {
    const error = (await r.json().catch(() => null)) as { detail?: string } | null
    throw new Error(
      error?.detail ??
        (r.status === 401
          ? 'Sign in to continue.'
          : r.status === 403
            ? 'Your account does not have access to this action.'
            : r.status >= 500
              ? 'Club Connect is temporarily unavailable. Please try again in a moment.'
              : 'The request could not be completed. Check your information and try again.'),
    )
  }
  if (
    /^(application\/(pdf|octet-stream)|text\/csv|image\/(png|jpeg|webp))/.test(
      r.headers.get('content-type') ?? '',
    )
  )
    return (await r.blob()) as T
  return r.status === 204 || r.status === 202 ? (undefined as T) : (r.json() as Promise<T>)
}
export const pretty = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase())
export const time = (s: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(s)) + ' IST'
