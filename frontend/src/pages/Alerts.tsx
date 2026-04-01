import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, Filter, CheckCircle, AlertTriangle, ExternalLink } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { RiskBadge, StatusBadge } from '../components/ui/RiskBadge'
import { EmptyState } from '../components/ui/EmptyState'
import { findingsApi } from '../lib/api'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'

const RISK_FILTERS = ['all', 'critical', 'high', 'medium', 'low']
const STATUS_FILTERS = ['all', 'new', 'reviewing', 'resolved', 'false_positive']

export function Alerts() {
  const [findings, setFindings]  = useState<any[]>([])
  const [loading, setLoading]    = useState(true)
  const [riskFilter, setRisk]    = useState('all')
  const [statusFilter, setStatus] = useState('all')

  const load = async () => {
    setLoading(true)
    try {
      const params: any = {}
      if (riskFilter !== 'all')  params.risk_level = riskFilter
      if (statusFilter !== 'all') params.status = statusFilter
      const data = await findingsApi.list(params)
      setFindings(data)
    } catch {
      toast.error('Failed to load alerts')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [riskFilter, statusFilter])

  const resolve = async (id: string) => {
    try {
      const updated = await findingsApi.updateStatus(id, 'resolved')
      setFindings((prev) => prev.map((f) => (f.id === id ? updated : f)))
      toast.success('Marked as resolved')
    } catch {
      toast.error('Failed to update')
    }
  }

  const review = async (id: string) => {
    try {
      const updated = await findingsApi.updateStatus(id, 'reviewing')
      setFindings((prev) => prev.map((f) => (f.id === id ? updated : f)))
    } catch {
      toast.error('Failed to update')
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Filters */}
      <Card className="!p-4">
        <div className="flex flex-wrap gap-4">
          <div>
            <p className="mb-1.5 text-xs text-[rgb(var(--text-muted))]">Risk Level</p>
            <div className="flex gap-1">
              {RISK_FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setRisk(f)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-all ${
                    riskFilter === f
                      ? 'bg-brand-500 text-white'
                      : 'bg-[rgb(var(--surface-2))] text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]'
                  }`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs text-[rgb(var(--text-muted))]">Status</p>
            <div className="flex gap-1">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setStatus(f)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-all ${
                    statusFilter === f
                      ? 'bg-brand-500 text-white'
                      : 'bg-[rgb(var(--surface-2))] text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]'
                  }`}
                >
                  {f.replace('_', ' ').charAt(0).toUpperCase() + f.replace('_', ' ').slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Findings list */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : findings.length === 0 ? (
        <EmptyState
          icon={<Bell size={28} />}
          title="No alerts found"
          description="No findings match your current filters. Try adjusting the risk level or status filters."
        />
      ) : (
        <div className="space-y-2">
          <AnimatePresence>
            {findings.map((f) => (
              <motion.div
                key={f.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -8 }}
                layout
              >
                <Card className="!p-4">
                  <div className="flex items-start gap-4">
                    {/* Risk indicator */}
                    <div className={`mt-0.5 shrink-0 h-2 w-2 rounded-full ${
                      f.risk_level === 'critical' ? 'bg-red-500' :
                      f.risk_level === 'high'     ? 'bg-orange-500' :
                      f.risk_level === 'medium'   ? 'bg-amber-500' : 'bg-emerald-500'
                    } ${f.status === 'new' ? 'animate-pulse-soft' : ''}`} />

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <p className="text-sm font-medium">{f.title || f.source}</p>
                        <RiskBadge level={f.risk_level} />
                        <StatusBadge status={f.status} />
                        <span className="text-xs text-[rgb(var(--text-muted))]">
                          Score: {f.risk_score}/100
                        </span>
                      </div>
                      {f.snippet && (
                        <p className="text-xs text-[rgb(var(--text-secondary))] line-clamp-2 mb-2">
                          {f.snippet}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-3 text-xs text-[rgb(var(--text-muted))]">
                        <span>Source: <span className="font-mono">{f.source}</span></span>
                        {f.source_type && <span>Type: {f.source_type}</span>}
                        <span>{formatDistanceToNow(new Date(f.found_at), { addSuffix: true })}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 gap-1.5">
                      {f.source_url && (
                        <a
                          href={f.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] transition-colors
                                     hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))]"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                      {f.status !== 'reviewing' && f.status !== 'resolved' && (
                        <button
                          onClick={() => review(f.id)}
                          className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] transition-colors
                                     hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-900/20"
                          title="Mark reviewing"
                        >
                          <AlertTriangle size={14} />
                        </button>
                      )}
                      {f.status !== 'resolved' && (
                        <button
                          onClick={() => resolve(f.id)}
                          className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] transition-colors
                                     hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-900/20"
                          title="Mark resolved"
                        >
                          <CheckCircle size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
