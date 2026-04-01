import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Bell, Tag, CheckCircle, RefreshCw } from 'lucide-react'
import { Card, StatCard, SkeletonCard } from '../components/ui/Card'
import { TrendChart } from '../components/charts/TrendChart'
import { RiskBadge } from '../components/ui/RiskBadge'
import { dashboardApi, findingsApi } from '../lib/api'
import toast from 'react-hot-toast'
import { formatDistanceToNow } from 'date-fns'

const RISK_COLORS: Record<string, string> = {
  low: '#10b981', medium: '#f59e0b', high: '#f97316', critical: '#ef4444',
}

export function Dashboard() {
  const [data, setData]       = useState<any>(null)
  const [findings, setFindings] = useState<any[]>([])
  const [loading, setLoading]  = useState(true)
  const [scanning, setScanning] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [dash, recent] = await Promise.all([
        dashboardApi.get(),
        findingsApi.list({ limit: 5 }),
      ])
      setData(dash)
      setFindings(recent)
    } catch {
      toast.error('Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }

  const handleScan = async () => {
    setScanning(true)
    try {
      await findingsApi.scan()
      toast.success('Scan started — results will appear shortly')
    } catch {
      toast.error('Failed to start scan')
    } finally {
      setScanning(false)
    }
  }

  useEffect(() => { load() }, [])

  const riskDist = data
    ? Object.entries(data.risk_distribution).map(([name, value]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        value: value as number,
        color: RISK_COLORS[name] ?? '#6366f1',
      }))
    : []

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Actions bar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          OSINT monitoring overview
        </p>
        <button onClick={handleScan} disabled={scanning} className="btn-primary">
          <RefreshCw size={14} className={scanning ? 'animate-spin' : ''} />
          {scanning ? 'Scanning…' : 'Run Scan'}
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatCard label="Total Findings" value={data?.total_findings ?? 0}
              icon={<Bell size={18} />} color="brand" />
            <StatCard label="New Alerts" value={data?.new_findings ?? 0}
              sub="Awaiting review" icon={<AlertTriangle size={18} />} color="amber" />
            <StatCard label="Critical / High" value={`${data?.critical_count ?? 0} / ${data?.high_count ?? 0}`}
              sub="Needs immediate attention" icon={<AlertTriangle size={18} />} color="red" />
            <StatCard label="Active Keywords" value={data?.active_keywords ?? 0}
              icon={<Tag size={18} />} color="emerald" />
          </>
        )}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <p className="mb-4 text-sm font-medium">Findings — Last 7 Days</p>
          {loading ? (
            <div className="skeleton h-40 w-full" />
          ) : (
            <TrendChart data={data?.trend_7d ?? []} />
          )}
        </Card>

        <Card>
          <p className="mb-4 text-sm font-medium">Risk Distribution</p>
          {loading ? (
            <div className="skeleton h-40 w-full" />
          ) : (
            <div className="space-y-2">
              {riskDist.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-sm">
                  <span className="text-[rgb(var(--text-secondary))]">{item.name}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 rounded-full bg-[rgb(var(--surface-2))]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min((item.value / (data?.total_findings || 1)) * 100, 100)}%` }}
                        transition={{ duration: 0.6, ease: 'easeOut' }}
                        className="h-full rounded-full"
                        style={{ background: item.color }}
                      />
                    </div>
                    <span className="w-8 text-right font-medium">{item.value}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent findings */}
      <Card>
        <p className="mb-4 text-sm font-medium">Recent Findings</p>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="skeleton h-12 w-full" />
            ))}
          </div>
        ) : findings.length === 0 ? (
          <p className="py-8 text-center text-sm text-[rgb(var(--text-muted))]">
            No findings yet — run a scan to get started.
          </p>
        ) : (
          <div className="divide-y divide-[rgb(var(--border))]">
            {findings.map((f) => (
              <motion.div
                key={f.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-start gap-3 py-3"
              >
                <RiskBadge level={f.risk_level} />
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium">{f.title || f.source}</p>
                  <p className="truncate text-xs text-[rgb(var(--text-muted))]">{f.snippet}</p>
                </div>
                <span className="shrink-0 text-xs text-[rgb(var(--text-muted))]">
                  {formatDistanceToNow(new Date(f.found_at), { addSuffix: true })}
                </span>
              </motion.div>
            ))}
          </div>
        )}
      </Card>

      {/* Top sources */}
      {!loading && (data?.top_sources?.length ?? 0) > 0 && (
        <Card>
          <p className="mb-4 text-sm font-medium">Top Sources</p>
          <div className="space-y-2">
            {data.top_sources.map((s: any) => (
              <div key={s.source} className="flex items-center justify-between text-sm">
                <span className="text-[rgb(var(--text-secondary))] font-mono text-xs">{s.source}</span>
                <span className="badge badge-new">{s.count} hits</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
