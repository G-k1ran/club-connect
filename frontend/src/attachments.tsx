import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, institution } from './api'
import { Button } from './ui'

export function Attachment({
  kind,
  target,
  upload,
  label,
  onUploaded,
}: {
  kind: string
  target: string
  upload?: boolean
  label: string
  onUploaded?: () => void
}) {
  const path = '/attachments/' + kind + '/' + target
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (data: FormData) => api(path, 'PUT', data),
    onSuccess: async () => {
      if (kind === 'CLUB_LOGO') await client.invalidateQueries({ queryKey: ['club-logo', target] })
      onUploaded?.()
    },
  })
  const read = useMutation({
    mutationFn: async () => {
      const file = await api<Blob>(path)
      const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
      const ext = bytes[0] === 137 ? 'png' : bytes[0] === 255 ? 'jpg' : 'pdf'
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = kind.toLowerCase().replaceAll('_', '-') + '.' + ext
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
  })
  const accepts =
    kind === 'RESUME'
      ? 'application/pdf'
      : kind === 'RECEIPT'
        ? 'application/pdf,image/png,image/jpeg'
        : 'image/png,image/jpeg'
  return (
    <div className="manage">
      <Button outlined onClick={() => read.mutate()} disabled={read.isPending}>
        Download {label}
      </Button>
      {upload && (
        <form
          className="draft"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            save.mutate(new FormData(form), { onSuccess: () => form.reset() })
          }}
        >
          <label>
            Choose {label}
            <input type="file" name="file" accept={accepts} required />
          </label>
          {kind === 'CLUB_LOGO' && (
            <small>
              Use a PNG or JPG image up to 5 MB. It appears across the club directory and event pages.
            </small>
          )}
          <Button disabled={save.isPending}>Upload {label}</Button>
        </form>
      )}
      {save.isSuccess && <p role="status">File saved.</p>}
      {(save.error ?? read.error) && (
        <p className="error" role="alert">
          {(save.error ?? read.error)?.message}
        </p>
      )}
    </div>
  )
}

export function ClubLogo({ clubId, name, size = 54 }: { clubId: string; name: string; size?: number }) {
  const image = useQuery({
    queryKey: ['club-logo', clubId],
    queryFn: async () => {
      try {
        return await api<Blob>(
          `/attachments/public/${encodeURIComponent(institution)}/clubs/${encodeURIComponent(clubId)}/logo`,
        )
      } catch {
        return null
      }
    },
    enabled: Boolean(clubId),
    staleTime: 2 * 60 * 1000,
    retry: false,
  })
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    if (!image.data) {
      setSrc(undefined)
      return
    }
    const objectUrl = URL.createObjectURL(image.data)
    setSrc(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [image.data])
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '?'
  return (
    <span
      className="club-logo"
      style={{ width: size, height: size, fontSize: Math.max(12, size * 0.34) }}
      role="img"
      aria-label={name + ' logo'}
    >
      {src ? <img src={src} alt="" /> : <span>{initials}</span>}
    </span>
  )
}

export function Avatar({ accountId, name, size = 40 }: { accountId: string; name: string; size?: number }) {
  const image = useQuery({
    queryKey: ['avatar', accountId],
    queryFn: async () => {
      try {
        return await api<Blob>('/attachments/AVATAR/' + accountId)
      } catch {
        return null
      }
    },
    enabled: Boolean(accountId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    if (!image.data) {
      setSrc(undefined)
      return
    }
    const objectUrl = URL.createObjectURL(image.data)
    setSrc(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [image.data])
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '?'
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}
      role="img"
      aria-label={name + ' profile picture'}
    >
      {src ? <img src={src} alt="" /> : initials}
    </span>
  )
}
