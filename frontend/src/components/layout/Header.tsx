import { Search, Moon, Sun, Bell, LogOut, RefreshCw } from 'lucide-react'
import { useUIStore, useAuthStore } from '../../lib/store'
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { torApi } from '../../lib/api'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'

function TorBadge() {
  const [status, setStatus] = useState<{ connected: boolean; exit_ip: string | null } | null>(null)
  const [renewing, setRenewing] = useState(false)

  const check = async () => {
    try {
      const s = await torApi.status()
      setStatus(s)
    } catch {
      setStatus({ connected: false, exit_ip: null })
    }
  }

  const renew = async () => {
    setRenewing(true)
    try {
      await torApi.renew()
      toast.success('New TOR circuit requested')
      setTimeout(check, 3000)
    } catch {
      toast.error('Failed to renew circuit')
    } finally {
      setRenewing(false)
    }
  }

  useEffect(() => {
    check()
    const id = setInterval(check, 60_000)
    return () => clearInterval(id)
  }, [])

  if (!status) return null

  return (
    <div className="flex items-center gap-1.5">
      <div
        title={status.connected ? `TOR connected — exit: ${status.exit_ip}` : 'TOR not connected'}
        className={clsx(
          'flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors cursor-default',
          status.connected
            ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400'
            : 'border-red-400/30 bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400'
        )}
      >
        <span className={clsx(
          'inline-block h-1.5 w-1.5 rounded-full',
          status.connected ? 'bg-emerald-500 animate-pulse-soft' : 'bg-red-500'
        )} />
        TOR {status.connected ? 'ON' : 'OFF'}
        {status.connected && status.exit_ip && (
          <span className="font-mono opacity-70">{status.exit_ip}</span>
        )}
      </div>
      {status.connected && (
        <button
          onClick={renew}
          disabled={renewing}
          title="New TOR circuit"
          className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] transition-colors
                     hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))]"
        >
          <RefreshCw size={13} className={renewing ? 'animate-spin' : ''} />
        </button>
      )}
    </div>
  )
}

export function Header({ title }: { title: string }) {
  const { theme, setTheme } = useUIStore()
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b
                       border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-6">
      <h1 className="text-sm font-semibold">{title}</h1>

      <div className="flex flex-1 max-w-sm">
        <div className="relative w-full">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--text-muted))]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search findings…"
            className="input pl-8 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* TOR status */}
        <TorBadge />

        {/* Theme toggle */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="rounded-xl p-2 text-[rgb(var(--text-muted))] transition-colors
                     hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))]"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* Alerts bell */}
        <button
          onClick={() => navigate('/alerts')}
          className="relative rounded-xl p-2 text-[rgb(var(--text-muted))] transition-colors
                     hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))]"
        >
          <Bell size={16} />
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse-soft" />
        </button>

        {/* Avatar */}
        <div className="flex items-center gap-2 ml-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-brand-600
                          dark:bg-brand-900/40 dark:text-brand-400 text-xs font-semibold">
            {user?.full_name?.[0] ?? 'U'}
          </div>
          <button
            onClick={handleLogout}
            className="rounded-xl p-1.5 text-[rgb(var(--text-muted))] transition-colors
                       hover:bg-[rgb(var(--surface-2))] hover:text-red-500"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </header>
  )
}
