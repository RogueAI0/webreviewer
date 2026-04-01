import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
  glass?: boolean
  onClick?: () => void
}

export function Card({ children, className, glass, onClick }: CardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      onClick={onClick}
      className={clsx(glass ? 'glass' : 'card', 'p-5', onClick && 'cursor-pointer', className)}
    >
      {children}
    </motion.div>
  )
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  color = 'brand',
}: {
  label: string
  value: string | number
  sub?: string
  icon: ReactNode
  color?: 'brand' | 'red' | 'amber' | 'emerald'
}) {
  const colorMap = {
    brand:   'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400',
    red:     'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
    amber:   'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
  }

  return (
    <Card>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{label}</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
          {sub && <p className="mt-0.5 text-xs text-[rgb(var(--text-muted))]">{sub}</p>}
        </div>
        <span className={clsx('rounded-xl p-2.5', colorMap[color])}>{icon}</span>
      </div>
    </Card>
  )
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card p-5 space-y-3">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton h-8 w-16" />
      {Array.from({ length: lines - 2 }).map((_, i) => (
        <div key={i} className="skeleton h-3 w-full" />
      ))}
    </div>
  )
}
