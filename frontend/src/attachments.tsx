import { useMutation } from '@tanstack/react-query'
import { api } from './api'
import { Button } from './ui'

export function Attachment({
  kind,
  target,
  upload,
  label,
}: {
  kind: string
  target: string
  upload?: boolean
  label: string
}) {
  const path = '/attachments/' + kind + '/' + target
  const save = useMutation({ mutationFn: (data: FormData) => api(path, 'PUT', data) })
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
