import { Link } from 'react-router-dom'

export function NotFound({
  message = 'That page does not exist.',
  backTo = '/',
  backLabel = 'Home',
}: {
  message?: string
  backTo?: string
  backLabel?: string
}) {
  return (
    <div className="py-16 text-center">
      <p className="text-ink-muted">{message}</p>
      <Link to={backTo} className="mt-4 inline-block text-pointer-c hover:text-ink">
        Back to {backLabel}
      </Link>
    </div>
  )
}
