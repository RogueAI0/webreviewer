import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

const TITLES: Record<string, string> = {
  '/':          'Dashboard',
  '/alerts':    'Alerts Feed',
  '/keywords':     'Keyword Manager',
  '/credentials':  'Credentials & Domains',
  '/explorer':     'Data Explorer',
  '/settings':  'Settings',
}

export function AppLayout() {
  const { pathname } = useLocation()
  const title = TITLES[pathname] ?? 'WebReviewer'

  return (
    <div className="flex h-screen overflow-hidden bg-[rgb(var(--bg))]">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header title={title} />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
