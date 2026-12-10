import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, time } from './api'
import { Button, State, useAuth } from './ui'
import { FeedbackForm } from './community'

type Code = { token: string; expiresAt: string; image: string }
type RosterEntry = { accountId: string; displayName: string; checkedInAt?: string }
type Certificate = { id: string; title: string; issuedAt: string; revokedAt?: string; sha256?: string }
type Attendance = {
  totalPoints: number
  attendance: { eventId: string; title: string; status: string; checkedInAt: string; points: number }[]
}
type Verification = { id: string; title: string; issuedAt: string; valid: boolean; sha256?: string }

export function AttendanceTools({ eventId }: { eventId: string }) {
  const path = '/management/events/' + eventId + '/attendance'
  const query = useQueryClient()
  const roster = useQuery({
    queryKey: ['roster', eventId],
    queryFn: () => api<RosterEntry[]>(path),
    refetchInterval: 5000,
  })
  const [show, setShow] = useState(false)
  const [code, setCode] = useState<Code>()
  const open = useMutation({ mutationFn: () => api<Code>(path + '/open', 'POST'), onSuccess: setCode })
  const close = useMutation({
    mutationFn: () => api(path + '/close', 'POST'),
    onSuccess: () => setCode(undefined),
  })
  const manual = useMutation({
    mutationFn: (id: string) => api(path + '/' + id, 'POST'),
    onSuccess: () => void query.invalidateQueries({ queryKey: ['roster', eventId] }),
  })
  useEffect(() => {
    if (!code) return
    const timer = setTimeout(() => setCode(undefined), Math.max(0, Date.parse(code.expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [code])
  const error = open.error ?? close.error ?? manual.error
  return (
    <div className="attendance-tools">
      <Button outlined onClick={() => setShow(!show)}>
        {show ? 'Hide attendance' : 'Attendance'}
      </Button>
      {show && (
        <div className="card">
          <div className="actions">
            <Button disabled={open.isPending} onClick={() => open.mutate()}>
              {code ? 'Refresh QR code' : 'Open attendance QR'}
            </Button>
            <Button outlined disabled={close.isPending} onClick={() => close.mutate()}>
              Close attendance
            </Button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error.message}
            </p>
          )}
          {code && (
            <div className="qr">
              <img src={'data:image/png;base64,' + code.image} alt="Scan this code to check in" />
              <p>Expires {time(code.expiresAt)}</p>
              <label>
                Manual check-in token
                <input value={code.token} readOnly onFocus={(event) => event.target.select()} />
              </label>
            </div>
          )}
          <State loading={roster.isPending} error={roster.error} empty={!roster.data?.length}>
            {roster.data?.map((r) => (
              <div className="row" key={r.accountId}>
                <strong>{r.displayName}</strong>
                {r.checkedInAt ? (
                  <small>{time(r.checkedInAt)}</small>
                ) : (
                  <Button outlined disabled={manual.isPending} onClick={() => manual.mutate(r.accountId)}>
                    Mark present
                  </Button>
                )}
              </div>
            ))}
          </State>
        </div>
      )}
    </div>
  )
}

function extractToken(input: string) {
  try {
    return new URLSearchParams(new URL(input).hash.slice(1)).get('token') ?? input.trim()
  } catch {
    return input.trim()
  }
}
type CodeDetection = { rawValue: string }
type BrowserDetector = new (options: { formats: string[] }) => {
  detect: (source: HTMLVideoElement) => Promise<CodeDetection[]>
}

export function CheckIn() {
  const location = useLocation()
  const { profile, ready } = useAuth()
  const fragment = new URLSearchParams(location.hash.slice(1)).get('token')
  const [token, setToken] = useState(() => fragment ?? sessionStorage.getItem('campus-check-in') ?? '')
  const [scanning, setScanning] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const check = useMutation({
    mutationFn: () => api('/attendance/check-in', 'POST', { token: extractToken(token) }),
    onSuccess: () => sessionStorage.removeItem('campus-check-in'),
  })
  useEffect(() => {
    if (fragment) sessionStorage.setItem('campus-check-in', fragment)
  }, [fragment])
  useEffect(() => {
    if (!scanning) return
    const Detector = (window as Window & { BarcodeDetector?: BrowserDetector }).BarcodeDetector
    if (!Detector || !navigator.mediaDevices) {
      setCameraError('Camera scanning is unavailable in this browser. Paste the token instead.')
      setScanning(false)
      return
    }
    let stopped = false
    let stream: MediaStream | undefined
    let timer: number | undefined
    async function start() {
      try {
        if (!Detector) return
        const detector = new Detector({ formats: ['qr_code'] })
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        })
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        const player = video.current
        if (!player) return
        player.srcObject = stream
        await player.play()
        const scan = async () => {
          if (stopped) return
          try {
            const match = (await detector.detect(player))[0]
            if (match) {
              setToken(extractToken(match.rawValue))
              setScanning(false)
              return
            }
            timer = window.setTimeout(scan, 250)
          } catch {
            setCameraError('Could not read the camera. Paste the token instead.')
            setScanning(false)
          }
        }
        void scan()
      } catch {
        if (!stopped) {
          setCameraError('Could not access the camera. Paste the token instead.')
          setScanning(false)
        }
      }
    }
    void start()
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [scanning])
  return (
    <section className="wrap section">
      <h1>Event check-in</h1>
      <p className="lede">Use the QR code or token provided by your club organizer.</p>
      {!ready ? (
        <p role="status">Restoring your session…</p>
      ) : !profile ? (
        <Button asChild>
          <Link to="/login?next=/check-in">Sign in to check in</Link>
        </Button>
      ) : profile.role !== 'STUDENT' ? (
        <p>Sign in with a student account to check in.</p>
      ) : (
        <form
          className="card checkin"
          onSubmit={(event) => {
            event.preventDefault()
            check.mutate()
          }}
        >
          <div className="actions">
            <Button
              type="button"
              outlined
              onClick={() => {
                setCameraError('')
                setScanning(!scanning)
              }}
            >
              {scanning ? 'Stop camera' : 'Scan with camera'}
            </Button>
          </div>
          {scanning && <video ref={video} muted playsInline />}
          {cameraError && <p role="status">{cameraError}</p>}
          <label>
            Attendance token
            <input value={token} onChange={(event) => setToken(event.target.value)} required />
          </label>
          {check.error && (
            <p className="error" role="alert">
              {check.error.message}
            </p>
          )}
          {check.isSuccess && (
            <p className="state" role="status">
              Attendance recorded.
            </p>
          )}
          <Button disabled={check.isPending || !token.trim()}>Confirm check-in</Button>
        </form>
      )}
    </section>
  )
}
export function StudentProgress() {
  const participation = useQuery({
    queryKey: ['participation'],
    queryFn: () => api<Attendance>('/me/participation'),
  })
  const certificates = useQuery({
    queryKey: ['certificates'],
    queryFn: () => api<Certificate[]>('/me/certificates'),
  })
  const download = useMutation({
    mutationFn: async (id: string) => {
      const bytes = await api<Blob>('/me/certificates/' + id + '/download')
      const uri = URL.createObjectURL(bytes)
      const anchor = document.createElement('a')
      anchor.href = uri
      anchor.download = 'club-connect-' + id + '.pdf'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(uri), 1000)
    },
  })
  return (
    <div className="dashboard-grid progress">
      <section className="card">
        <div className="section-head">
          <h2>Attendance and points</h2>
          {participation.data && <span className="tag">{participation.data.totalPoints} points</span>}
        </div>
        <State
          loading={participation.isPending}
          error={participation.error}
          empty={!participation.data?.attendance.length}
        >
          {participation.data?.attendance.map((row) => (
            <div className="row" key={row.eventId}>
              <div>
                <strong>{row.title}</strong>
                <small>{time(row.checkedInAt)}</small>
              </div>
              <div className="actions">
                <span>{row.points} points</span>
                {row.status === 'COMPLETED' && <FeedbackForm eventId={row.eventId} />}
              </div>
            </div>
          ))}
        </State>
      </section>
      <section className="card">
        <h2>Certificates</h2>
        {download.error && (
          <p className="error" role="alert">
            {download.error.message}
          </p>
        )}
        <State
          loading={certificates.isPending}
          error={certificates.error}
          empty={!certificates.data?.length}
        >
          {certificates.data?.map((c) => (
            <div className="row" key={c.id}>
              <div>
                <strong>{c.title}</strong>
                <small>{c.revokedAt ? 'Revoked' : time(c.issuedAt)}</small>
              </div>
              {!c.revokedAt && (
                <Button outlined disabled={download.isPending} onClick={() => download.mutate(c.id)}>
                  Download PDF
                </Button>
              )}
            </div>
          ))}
        </State>
      </section>
    </div>
  )
}
export function VerifyCertificate({ id }: { id: string }) {
  const result = useQuery({
    queryKey: ['certificate', id],
    queryFn: () => api<Verification>('/public/certificates/' + encodeURIComponent(id)),
  })
  return (
    <section className="wrap section">
      <h1>Verify a certificate</h1>
      <State loading={result.isPending} error={result.error}>
        {result.data && (
          <article className="card checkin">
            <h2>{result.data.valid ? 'Valid certificate' : 'Revoked certificate'}</h2>
            <p>{result.data.title}</p>
            <p>Issued {time(result.data.issuedAt)}</p>
            <p>Reference {result.data.id}</p>
            {result.data.sha256 && (
              <label>
                SHA-256 fingerprint
                <input value={result.data.sha256} readOnly onFocus={(event) => event.target.select()} />
              </label>
            )}
          </article>
        )}
      </State>
    </section>
  )
}
