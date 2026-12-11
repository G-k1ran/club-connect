import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, pretty, time, type Club, type Role } from './api'
import { Button, State, useAuth } from './ui'
import { Attachment, Avatar, ClubLogo } from './attachments'

type Person = { displayName: string; email: string; department?: string; interests?: string }
type Account = {
  id: string
  displayName: string
  email: string
  role: Role
  enabled: boolean
  verified: boolean
  clubAccessCount: number
  clubAccess: string
  clubAccessIds?: string
}
type Audit = {
  action: string
  targetId: string
  target: string
  detail?: string
  createdAt: string
  actor: string
}

export function ProfileSettings() {
  const { profile } = useAuth()
  const cache = useQueryClient()
  const query = useQuery({ queryKey: ['profile'], queryFn: () => api<Person>('/me/profile') })
  return (
    <>
      <h1>Profile settings</h1>
      <p className="lede">Update your campus profile.</p>
      <State loading={query.isPending} error={query.error}>
        {query.data && <ProfileForm person={query.data} />}
      </State>
      {profile && (
        <div className="card manage">
          <h2>Profile picture</h2>
          <div className="profile-photo-preview">
            <Avatar accountId={profile.id} name={profile.displayName} size={84} />
            <p>Shown across your signed-in Club Connect pages.</p>
          </div>
          <Attachment
            kind="AVATAR"
            target={profile.id}
            label="profile image"
            upload
            onUploaded={() => void cache.invalidateQueries({ queryKey: ['avatar', profile.id] })}
          />
        </div>
      )}
      <AccountSecurity />
    </>
  )
}
function ProfileForm({ person }: { person: Person }) {
  const query = useQueryClient()
  const save = useMutation({
    mutationFn: (body: unknown) => api<Person>('/me/profile', 'PUT', body),
    onSuccess: (data) => {
      query.setQueryData(['profile'], data)
      void query.invalidateQueries({ queryKey: ['recommendations'] })
    },
  })
  return (
    <form
      className="card draft"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(Object.fromEntries(new FormData(event.currentTarget)))
      }}
    >
      <label>
        Display name
        <input name="displayName" defaultValue={person.displayName} required maxLength={120} />
      </label>
      <label>
        Email address
        <input value={person.email} readOnly />
      </label>
      <label>
        Department
        <input name="department" defaultValue={person.department} maxLength={100} />
      </label>
      <label>
        Interests
        <input name="interests" defaultValue={person.interests} maxLength={500} />
      </label>
      <Button disabled={save.isPending}>Save profile</Button>
      {save.isSuccess && <p role="status">Profile saved.</p>}
      {save.error && (
        <p className="error" role="alert">
          {save.error.message}
        </p>
      )}
    </form>
  )
}
export function Administration() {
  const { profile } = useAuth()
  if (profile?.role !== 'SUPER_ADMIN')
    return (
      <p role="alert" className="error">
        Campus administration access is required.
      </p>
    )
  return <AdminTools />
}
function AdminTools() {
  const query = useQueryClient()
  const [accountSearch, setAccountSearch] = useState('')
  const accounts = useQuery({
    queryKey: ['admin-accounts'],
    queryFn: () => api<Account[]>('/admin/accounts'),
  })
  const clubs = useQuery({ queryKey: ['managed-clubs'], queryFn: () => api<Club[]>('/management/clubs') })
  const audit = useQuery({ queryKey: ['admin-audit'], queryFn: () => api<Audit[]>('/admin/audit') })
  const auditChanged = () => void query.invalidateQueries({ queryKey: ['admin-audit'] })
  const create = useMutation({
    mutationFn: (body: unknown) => api('/admin/clubs', 'POST', body),
    onSuccess: () => {
      void query.invalidateQueries({ queryKey: ['managed-clubs'] })
      auditChanged()
    },
  })
  const update = useMutation({
    mutationFn: ({ id, role, enabled }: { id: string; role: Role; enabled: boolean }) =>
      api('/admin/accounts/' + id, 'PUT', { role, enabled }),
    onSuccess: () => {
      void query.invalidateQueries({ queryKey: ['admin-accounts'] })
      auditChanged()
    },
  })
  const assign = useMutation({
    mutationFn: ({ club, account, assigned }: { club: string; account: string; assigned: boolean }) =>
      api('/admin/clubs/' + club + '/assignments/' + account, 'PUT', { assigned }),
    onSuccess: () => {
      void query.invalidateQueries({ queryKey: ['admin-accounts'] })
      auditChanged()
    },
  })
  const visibleAccounts = accounts.data?.filter((a) =>
    (a.displayName + ' ' + a.email + ' ' + a.role + ' ' + a.clubAccess)
      .toLowerCase()
      .includes(accountSearch.toLowerCase().trim()),
  )
  const eligible = accounts.data?.filter(
    (a) => a.verified && a.enabled && ['CLUB_HEAD', 'FACULTY_COORDINATOR'].includes(a.role),
  )
  return (
    <>
      <h1>Campus administration</h1>
      <p className="lede">Manage accounts, club assignments, and audit history for this institution.</p>
      <section className="card manage">
        <h2>Create a club</h2>
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            create.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() })
          }}
        >
          <label>
            Name
            <input name="name" required maxLength={120} />
          </label>
          <label>
            Category
            <input name="category" required maxLength={50} />
          </label>
          <label>
            Description
            <textarea name="description" required maxLength={2000} />
          </label>
          <Button disabled={create.isPending}>Create club</Button>
        </form>
        {create.isSuccess && <p role="status">Club created.</p>}
        {create.error && (
          <p className="error" role="alert">
            {create.error.message}
          </p>
        )}
      </section>
      <section className="card manage">
        <h2>Club assignments</h2>
        {clubs.error && (
          <p className="error" role="alert">
            {clubs.error.message}
          </p>
        )}
        {!eligible?.length ? (
          <p>There are no eligible club heads or faculty members.</p>
        ) : (
          <form
            className="draft"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              assign.mutate({
                club: String(form.get('club')),
                account: String(form.get('account')),
                assigned: form.get('action') === 'grant',
              })
            }}
          >
            <label>
              Club
              <select name="club" required>
                {clubs.data?.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Account
              <select name="account" required>
                {eligible.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName} · {a.email} · {a.clubAccessCount} clubs
                  </option>
                ))}
              </select>
            </label>
            <label>
              Action
              <select name="action">
                <option value="grant">Grant access</option>
                <option value="revoke">Revoke access</option>
              </select>
            </label>
            <Button disabled={assign.isPending || !clubs.data?.length}>Save assignment</Button>
          </form>
        )}
        {assign.isSuccess && <p role="status">Assignment saved.</p>}
        {assign.error && (
          <p className="error" role="alert">
            {assign.error.message}
          </p>
        )}
      </section>
      <section className="card manage">
        <h2>Club logos</h2>
        <p>
          Upload or replace a logo. It updates across the directory, event listings, calendar, and club
          workspaces.
        </p>
        <State loading={clubs.isPending} error={clubs.error} empty={!clubs.data?.length}>
          {clubs.data?.map((club) => (
            <div className="row club-logo-admin-row" key={club.id}>
              <div className="club-name-line">
                <ClubLogo clubId={club.id} name={club.name} size={48} />
                <div>
                  <strong>{club.name}</strong>
                  <small>{club.category}</small>
                </div>
              </div>
              <Attachment kind="CLUB_LOGO" target={club.id} label={`${club.name} logo`} upload />
            </div>
          ))}
        </State>
      </section>
      <section className="card manage">
        <div className="section-head">
          <div>
            <h2>Account directory</h2>
            <p>Search verified and unverified accounts, see current club access, and update roles.</p>
          </div>
          <label className="admin-account-search">
            <span className="sr-only">Search accounts</span>
            <input
              type="search"
              value={accountSearch}
              onChange={(event) => setAccountSearch(event.target.value)}
              placeholder="Search name, email, role, or club"
            />
          </label>
        </div>
        {update.error && (
          <p className="error" role="alert">
            {update.error.message}
          </p>
        )}
        <State loading={accounts.isPending} error={accounts.error} empty={!visibleAccounts?.length}>
          {visibleAccounts?.map((a) => (
            <AccountEntry
              key={a.id + a.role + String(a.enabled)}
              account={a}
              busy={update.isPending}
              save={(role, enabled) => update.mutate({ id: a.id, role, enabled })}
            />
          ))}
        </State>
      </section>
      <section className="card manage">
        <h2>Audit history</h2>
        <State loading={audit.isPending} error={audit.error} empty={!audit.data?.length}>
          {audit.data?.map((a) => (
            <div className="row" key={a.createdAt + a.targetId + a.action}>
              <div>
                <strong>{pretty(a.action)}</strong>
                <small>
                  {a.actor} · {a.target}
                </small>
                {a.detail && <small>{a.detail}</small>}
              </div>
              <small>{time(a.createdAt)}</small>
            </div>
          ))}
        </State>
      </section>
    </>
  )
}
function AccountEntry({
  account,
  busy,
  save,
}: {
  account: Account
  busy: boolean
  save: (role: Role, enabled: boolean) => void
}) {
  const [role, setRole] = useState(account.role)
  const [enabled, setEnabled] = useState(account.enabled)
  const clubNames = account.clubAccess
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  const clubIds = account.clubAccessIds?.split(',').filter(Boolean) ?? []
  return (
    <div className="row">
      <div>
        <strong>{account.displayName}</strong>
        <small>
          {account.email} · {account.verified ? 'Verified' : 'Unverified'} ·{' '}
          {account.enabled ? 'Active' : 'Disabled'}
        </small>
        <small>Club access ({account.clubAccessCount})</small>
        {clubIds.length ? (
          <div className="club-access-logos">
            {clubIds.map((id, index) => (
              <span className="club-name-line" key={id}>
                <ClubLogo clubId={id} name={clubNames[index] ?? 'Club'} size={30} />
                {clubNames[index] ?? 'Assigned club'}
              </span>
            ))}
          </div>
        ) : (
          <small>{account.clubAccess || 'None assigned'}</small>
        )}
      </div>
      {account.role === 'SUPER_ADMIN' ? (
        <span className="tag">Super admin</span>
      ) : (
        <div className="actions">
          <select
            aria-label={'Role for ' + account.displayName}
            value={role}
            onChange={(event) => setRole(event.target.value as Role)}
          >
            <option value="STUDENT">Student</option>
            <option value="CLUB_HEAD">Club head</option>
            <option value="FACULTY_COORDINATOR">Faculty coordinator</option>
          </select>
          <select
            aria-label={'Account status for ' + account.displayName}
            value={String(enabled)}
            onChange={(event) => setEnabled(event.target.value === 'true')}
          >
            <option value="true">Active</option>
            <option value="false">Disabled</option>
          </select>
          <Button
            outlined
            disabled={busy || (enabled === account.enabled && role === account.role)}
            onClick={() => save(role, enabled)}
          >
            Save access
          </Button>
        </div>
      )}
    </div>
  )
}

type ActiveSession = { id: string; lastUsedAt: string; expiresAt: string; current: boolean }
function AccountSecurity() {
  const { update } = useAuth()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const sessions = useQuery({
    queryKey: ['active-sessions'],
    queryFn: () => api<ActiveSession[]>('/auth/sessions'),
  })
  const signIn = () => {
    update(null)
    navigate('/login', { replace: true })
  }
  const revoke = useMutation({
    mutationFn: (session: ActiveSession) => api('/auth/sessions/' + session.id, 'DELETE'),
    onSuccess: (_value, session) => {
      if (session.current) signIn()
      else void cache.invalidateQueries({ queryKey: ['active-sessions'] })
    },
  })
  const change = useMutation({
    mutationFn: (body: unknown) => api('/auth/password', 'PUT', body),
    onSuccess: signIn,
  })
  return (
    <>
      <section className="card manage">
        <h2>Change password</h2>
        <p>Changing your password signs you out of all sessions.</p>
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            change.mutate(Object.fromEntries(new FormData(event.currentTarget)))
          }}
        >
          <label>
            Current password
            <input name="current" type="password" autoComplete="current-password" maxLength={72} required />
          </label>
          <label>
            New password
            <input
              name="replacement"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              required
            />
          </label>
          <Button disabled={change.isPending}>Change password</Button>
        </form>
        {change.error && (
          <p className="error" role="alert">
            {change.error.message}
          </p>
        )}
      </section>
      <section className="card manage">
        <h2>Active sessions</h2>
        {revoke.error && (
          <p className="error" role="alert">
            {revoke.error.message}
          </p>
        )}
        <State loading={sessions.isPending} error={sessions.error} empty={!sessions.data?.length}>
          {sessions.data?.map((s) => (
            <div className="row" key={s.id}>
              <div>
                <strong>{s.current ? 'This session' : 'Another session'}</strong>
                <small>
                  Last used {time(s.lastUsedAt)} � Expires {time(s.expiresAt)}
                </small>
              </div>
              <Button
                outlined
                disabled={revoke.isPending}
                onClick={() => {
                  if (confirm('Revoke this session?')) revoke.mutate(s)
                }}
              >
                Revoke session
              </Button>
            </div>
          ))}
        </State>
      </section>
    </>
  )
}
