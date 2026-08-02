import { NavLink, Outlet } from 'react-router-dom'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm transition-colors ${
    isActive ? 'bg-surface-raised text-ink' : 'text-ink-muted hover:text-ink'
  }`

export function Layout() {
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <NavLink to="/" className="text-lg font-semibold tracking-tight">
            Algoceive
          </NavLink>
          <nav className="flex gap-1">
            <NavLink to="/learn" className={linkClass}>
              Learn
            </NavLink>
            <NavLink to="/problems" className={linkClass}>
              Practice
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
