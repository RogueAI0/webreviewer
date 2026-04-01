import { motion, AnimatePresence } from 'framer-motion'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Bell, Tag, Search, Settings,
  ChevronLeft, ChevronRight, Shield, KeyRound,
} from 'lucide-react'
import { clsx } from 'clsx'
import { useUIStore } from '../../lib/store'

const NAV = [
  { to: '/',          icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/alerts',    icon: Bell,            label: 'Alerts' },
  { to: '/keywords',     icon: Tag,      label: 'Keywords' },
  { to: '/credentials',  icon: KeyRound, label: 'Credentials' },
  { to: '/explorer',     icon: Search,   label: 'Data Explorer' },
  { to: '/settings',  icon: Settings,        label: 'Settings' },
]

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useUIStore()
  const w = sidebarCollapsed ? 64 : 220

  return (
    <motion.aside
      animate={{ width: w }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="relative flex h-screen flex-col border-r border-[rgb(var(--border))]
                 bg-[rgb(var(--surface))] shrink-0"
    >
      {/* Logo */}
      <div className={clsx(
        'flex h-14 items-center gap-2.5 px-4 border-b border-[rgb(var(--border))]',
        sidebarCollapsed && 'justify-center'
      )}>
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-500">
          <Shield size={14} className="text-white" />
        </div>
        <AnimatePresence>
          {!sidebarCollapsed && (
            <motion.span
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              className="text-sm font-semibold tracking-tight whitespace-nowrap overflow-hidden"
            >
              WebReviewer
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 p-2 pt-3">
        {NAV.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                isActive
                  ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400'
                  : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))]',
                sidebarCollapsed && 'justify-center'
              )
            }
          >
            <Icon size={17} className="shrink-0" />
            <AnimatePresence>
              {!sidebarCollapsed && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="whitespace-nowrap overflow-hidden"
                >
                  {label}
                </motion.span>
              )}
            </AnimatePresence>
          </NavLink>
        ))}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={toggleSidebar}
        className="absolute -right-3 top-16 z-10 flex h-6 w-6 items-center justify-center
                   rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--surface))]
                   text-[rgb(var(--text-muted))] shadow-card transition-colors
                   hover:text-[rgb(var(--text-primary))]"
      >
        {sidebarCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </button>
    </motion.aside>
  )
}
