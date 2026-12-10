import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { api, institution, type Session } from './api'
import { Button, useAuth } from './ui'

const schema = z.object({ email: z.string(), name: z.string().max(120), password: z.string().max(72) })
type Values = z.infer<typeof schema>
export type Mode = 'login' | 'register' | 'forgot' | 'verify' | 'reset'
const copy = {
  login: ['Welcome back', 'Sign in'],
  register: ['Create your student account', 'Create account'],
  forgot: ['Reset your password', 'Send reset link'],
  verify: ['Verify your email', 'Verify my email'],
  reset: ['Choose a new password', 'Set password'],
}
export function AccountPage({ mode }: { mode: Mode }) {
  const { update } = useAuth()
  const [message, setMessage] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const requestedPage =
    new URLSearchParams(location.search).get('next') ?? sessionStorage.getItem('club-connect-return') ?? ''
  const next = /^(?:\/clubs|\/check-in|\/events(?:#event-[0-9a-f-]{36})?)$/i.test(requestedPage)
    ? requestedPage
    : '/dashboard'
  const returnQuery = next === '/dashboard' ? '' : '?next=' + encodeURIComponent(next)
  const localMail = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  const linkToken = new URLSearchParams(location.hash.slice(1)).get('token') ?? ''
  const hasEmail = !['verify', 'reset'].includes(mode)
  const hasPassword = !['verify', 'forgot'].includes(mode)
  const { register, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', name: '', password: '' },
  })
  const submit = useMutation({
    mutationFn: async (values: Values) => {
      if (hasEmail && !z.email().safeParse(values.email).success)
        throw new Error('Enter a valid email address.')
      if ((mode === 'register' || mode === 'reset') && values.password.length < 12)
        throw new Error('Use a password of at least 12 characters.')
      if (mode === 'login') {
        update(
          await api<Session>('/auth/login', 'POST', { email: values.email, password: values.password }),
        )
        sessionStorage.removeItem('club-connect-return')
        navigate(next, { replace: true })
      } else if (mode === 'register') {
        await api('/auth/register', 'POST', { ...values, institution })
        if (next !== '/dashboard') sessionStorage.setItem('club-connect-return', next)
        setMessage('Check your email for a verification link. Open it within 30 minutes, then sign in.')
      } else if (mode === 'forgot') {
        await api('/auth/forgot', 'POST', { email: values.email })
        setMessage('If an eligible account exists, you will receive a reset link.')
      } else if (mode === 'verify') {
        await api('/auth/verify', 'POST', { token: linkToken })
        setMessage('Email verified. You can sign in now.')
      } else {
        await api('/auth/reset', 'POST', { token: linkToken, password: values.password })
        setMessage('Password updated. Sign in to continue.')
      }
    },
  })
  return (
    <section className="auth">
      <div className="card">
        <h1>{copy[mode][0]}</h1>
        {mode === 'login' && (
          <p>
            Students, club heads, faculty, and administrators all sign in here with their email address.
          </p>
        )}
        {mode === 'register' && (
          <p>
            Students can create an account here. Use your campus email if your institution requires one.
          </p>
        )}
        {message ? (
          <p className="state" role="status">
            {message}
          </p>
        ) : (
          <form onSubmit={handleSubmit((values) => submit.mutate(values))}>
            {mode === 'register' && (
              <label>
                Full name
                <input autoComplete="name" maxLength={120} required {...register('name')} />
              </label>
            )}
            {hasEmail && (
              <label>
                Email address
                <input type="email" autoComplete="email" maxLength={254} required {...register('email')} />
              </label>
            )}
            {hasPassword && (
              <label>
                Password
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'login' ? undefined : 12}
                  maxLength={72}
                  required
                  {...register('password')}
                />
              </label>
            )}
            {hasPassword && (
              <div className="password-tools">
                <Button
                  type="button"
                  outlined
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide password' : 'Show password'}
                </Button>
                {mode !== 'login' && <small>Use at least 12 characters.</small>}
              </div>
            )}
            {submit.error && (
              <p className="error" role="alert">
                {submit.error.message}
              </p>
            )}
            {!hasEmail && !linkToken && <p className="error">Open the link from your email.</p>}
            <Button disabled={submit.isPending || (!hasEmail && !linkToken)}>
              {submit.isPending ? 'Working…' : copy[mode][1]}
            </Button>
          </form>
        )}
        {message && (mode === 'register' || mode === 'forgot') && (
          <div className="auth-help">
            {localMail ? (
              <p>
                This local demo delivers email to{' '}
                <a href="http://localhost:8025/" target="_blank" rel="noreferrer">
                  Mailpit
                </a>
                .
              </p>
            ) : (
              <p>Check your spam folder and confirm you entered the correct email address.</p>
            )}
            <Button
              type="button"
              outlined
              onClick={() => {
                setMessage('')
                submit.reset()
              }}
            >
              {mode === 'register' ? 'Send another verification email' : 'Request another reset link'}
            </Button>
          </div>
        )}
        <div className="actions auth-links">
          {mode === 'login' ? (
            <>
              <Link to={'/register' + returnQuery}>Create an account</Link>
              <Link to={'/forgot' + returnQuery}>Forgot password?</Link>
            </>
          ) : (
            <Link to={'/login' + returnQuery}>
              {message && (mode === 'verify' || mode === 'reset')
                ? 'Continue to sign in'
                : 'Back to sign in'}
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
