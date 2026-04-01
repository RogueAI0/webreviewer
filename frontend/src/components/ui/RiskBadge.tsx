import { clsx } from 'clsx'

type Risk = 'low' | 'medium' | 'high' | 'critical'

const labels: Record<Risk, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}

export function RiskBadge({ level }: { level: Risk }) {
  return (
    <span className={clsx('badge', `badge-${level}`)}>
      <span className={clsx(
        'inline-block w-1.5 h-1.5 rounded-full',
        level === 'low' && 'bg-emerald-500',
        level === 'medium' && 'bg-amber-500',
        level === 'high' && 'bg-orange-500',
        level === 'critical' && 'bg-red-500',
      )} />
      {labels[level]}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    new: 'badge-new',
    reviewing: 'badge-medium',
    resolved: 'badge-resolved',
    false_positive: 'badge-resolved',
  }
  return (
    <span className={clsx('badge', map[status] ?? 'badge-resolved')}>
      {status.replace('_', ' ')}
    </span>
  )
}
