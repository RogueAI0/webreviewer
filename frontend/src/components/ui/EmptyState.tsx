import { motion } from 'framer-motion'
import { ReactNode } from 'react'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-20 text-center"
    >
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl
                      bg-[rgb(var(--surface-2))] text-[rgb(var(--text-muted))]">
        {icon}
      </div>
      <h3 className="mb-1 text-sm font-medium text-[rgb(var(--text-primary))]">{title}</h3>
      <p className="mb-6 max-w-xs text-sm text-[rgb(var(--text-secondary))]">{description}</p>
      {action}
    </motion.div>
  )
}
