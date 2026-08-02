export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <p className="font-mono text-sm text-ink-faint" role="status">
      {label}...
    </p>
  )
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-pointer-b/40 bg-pointer-b/10 p-4 text-sm text-pointer-b"
    >
      {message}
    </div>
  )
}
