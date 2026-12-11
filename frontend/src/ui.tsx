import { createContext, useContext, type ReactNode, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import type { Profile, Session } from './api'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
export const Auth = createContext<{
  profile: Profile | null
  ready: boolean
  update: (value: Session | null) => void
}>({ profile: null, ready: false, update: () => {} })
export const useAuth = () => useContext(Auth)
const variants = cva('button', {
  variants: { outlined: { true: 'outline', false: 'primary' } },
  defaultVariants: { outlined: false },
})
export function Button({
  asChild,
  outlined,
  className,
  ...props
}: ComponentProps<'button'> & { asChild?: boolean; outlined?: boolean }) {
  const Element = asChild ? Slot : 'button'
  return <Element className={twMerge(variants({ outlined }), className)} {...props} />
}
export function Brand() {
  return (
    <Link className="brand" to="/">
      <span className="brand-image-wrap">
        <img src="/club-connect-logo.webp" alt="" />
      </span>
      Club Connect
    </Link>
  )
}
export function State({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean
  error: Error | null
  empty?: boolean
  children: ReactNode
}) {
  if (loading)
    return (
      <p className="state" role="status">
        Loading campus data…
      </p>
    )
  if (error)
    return (
      <p className="error" role="alert">
        {error.message}
      </p>
    )
  if (empty) return <p className="state">Nothing to show here yet.</p>
  return children
}
