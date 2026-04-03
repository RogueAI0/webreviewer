import { useEffect, useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Globe, Plus, Square, Trash2, ChevronDown, ChevronRight,
  ExternalLink, AlertTriangle, CheckCircle, Clock, RefreshCw,
} from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { Toggle } from '../components/ui/Toggle'
import { EmptyState } from '../components/ui/EmptyState'
import { spiderApi, assetsApi } from '../lib/api'
import toast from 'react-hot-toast'
import { clsx } from 'clsx'
import { formatDistanceToNow, format } from 'date-fns'

type Status = 'pending' | 'running' | 'complete' | 'failed' | 'stopped'

interface Job {
  id: string
  seed_url: string
  domain: string
  status: Status
  max_depth: number
  max_pages: number
  use_tor: boolean
  pages_crawled: number
  pages_matched: number
  error_message?: string
  started_at?: string
  finished_at?: string
  created_at: string
}

interface Page {
  id: string
  url: string
  depth: number
  status_code?: number
  title?: string
  text_content?: string
  links_found: number
  keywords_matched: number
  crawled_at: string
}

const STATUS_CONFIG: Record<Status, { label: string; color: string; icon: typeof Clock }> = {
  pending:  { label: 'Pending',  color: 'text-[rgb(var(--text-muted))]', icon: Clock },
  running:  { label: 'Running',  color: 'text-brand-500', icon: RefreshCw },
  complete: { label: 'Complete', color: 'text-emerald-500', icon: CheckCircle },
  failed:   { label: 'Failed',   color: 'text-red-500', icon: AlertTriangle },
  stopped:  { label: 'Stopped',  color: 'text-amber-500', icon: Square },
}

function NewJobModal({ onCreated, onClose }: { onCreated: () => void; onClose: () => void }) {
  const [url, setUrl]         = useState('')
  const [depth, setDepth]     = useState(3)
  const [pages, setPages]     = useState(100)
  const [useTor, setUseTor]   = useState(false)
  const [domains, setDomains] = useState<any[]>([])
  const [saving, setSaving]   = useState(false)

  useEffect(() => {
    assetsApi.list({ asset_type: 'domain' }).then(setDomains).catch(() => {})
    assetsApi.list({ asset_type: 'credential' }).then((creds) =>
      setDomains((prev) => [...prev, ...creds])
    ).catch(() => {})
  }, [])

  const submit = async () => {
    if (!url.trim()) return
    setSaving(true)
    try {
      await spiderApi.start({ seed_url: url, max_depth: depth, max_pages: pages, use_tor: useTor })
      toast.success('Crawl started')
      onCreated()
      onClose()
    } catch {
      toast.error('Failed to start crawl')
    } finally {
      setSaving(false)
    }
  }

  const isOnion = url.includes('.onion')

  return (
    <div className="space-y-4">
      {/* Quick-fill from saved domains */}
      {domains.length > 0 && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Quick-fill from saved assets
          </label>
          <div className="flex flex-wrap gap-1.5">
            {domains.map((d) => {
              const val = d.site_url || (d.domain ? `https://${d.domain}` : '')
              if (!val) return null
              return (
                <button key={d.id} onClick={() => setUrl(val)}
                  className="rounded-lg border border-[rgb(var(--border))] px-2.5 py-1 text-xs
                             hover:border-brand-400 hover:text-brand-500 transition-colors">
                  {d.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
          Seed URL or Domain
        </label>
        <input className="input font-mono" placeholder="https://example.com or site.onion"
          value={url} onChange={(e) => setUrl(e.target.value)} />
        {isOnion && (
          <p className="mt-1 text-xs text-amber-500">
            .onion domain detected — TOR will be enabled automatically
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Max Depth: {depth}
          </label>
          <input type="range" min={1} max={10} value={depth}
            onChange={(e) => setDepth(Number(e.target.value))}
            className="w-full accent-brand-500" />
          <div className="flex justify-between text-xs text-[rgb(var(--text-muted))] mt-0.5">
            <span>Shallow (1)</span><span>Deep (10)</span>
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Max Pages: {pages}
          </label>
          <input type="range" min={10} max={500} step={10} value={pages}
            onChange={(e) => setPages(Number(e.target.value))}
            className="w-full accent-brand-500" />
          <div className="flex justify-between text-xs text-[rgb(var(--text-muted))] mt-0.5">
            <span>10</span><span>500</span>
          </div>
        </div>
      </div>

      <Toggle
        checked={useTor || isOnion}
        onChange={setUseTor}
        disabled={isOnion}
        label="Route through TOR"
      />

      <div className="flex gap-2 pt-1">
        <button onClick={submit} disabled={saving || !url.trim()} className="btn-primary flex-1">
          {saving ? 'Starting…' : 'Start Crawl'}
        </button>
        <button onClick={onClose} className="btn-secondary">Cancel</button>
      </div>
    </div>
  )
}

function JobRow({ job, onRefresh }: { job: Job; onRefresh: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [pages, setPages]       = useState<Page[]>([])
  const [pagesLoading, setPL]   = useState(false)
  const [matchedOnly, setMO]    = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Poll while running
  useEffect(() => {
    if (job.status === 'running') {
      pollRef.current = setInterval(onRefresh, 4000)
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [job.status])

  const loadPages = async () => {
    setPL(true)
    try {
      setPages(await spiderApi.pages(job.id, { limit: 100, matched_only: matchedOnly }))
    } finally {
      setPL(false)
    }
  }

  useEffect(() => {
    if (expanded) loadPages()
  }, [expanded, matchedOnly])

  const stop = async () => {
    try {
      await spiderApi.stopJob(job.id)
      onRefresh()
    } catch { toast.error('Failed to stop') }
  }

  const remove = async () => {
    if (!confirm('Delete this crawl job and all its pages?')) return
    try {
      await spiderApi.deleteJob(job.id)
      onRefresh()
    } catch { toast.error('Failed to delete') }
  }

  const cfg = STATUS_CONFIG[job.status]
  const Icon = cfg.icon
  const progress = job.max_pages > 0 ? (job.pages_crawled / job.max_pages) * 100 : 0

  return (
    <div className="card overflow-hidden">
      {/* Header row */}
      <div className="flex items-center gap-3 p-4 cursor-pointer select-none"
           onClick={() => setExpanded(!expanded)}>
        <button className="text-[rgb(var(--text-muted))]">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-medium truncate">{job.domain}</span>
            {job.use_tor && (
              <span className="badge bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400">
                TOR
              </span>
            )}
            <span className={clsx('flex items-center gap-1 text-xs font-medium', cfg.color)}>
              <Icon size={12} className={job.status === 'running' ? 'animate-spin' : ''} />
              {cfg.label}
            </span>
          </div>
          <p className="text-xs text-[rgb(var(--text-muted))] mt-0.5 truncate">{job.seed_url}</p>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-4 shrink-0 text-xs text-[rgb(var(--text-secondary))]">
          <div className="text-center hidden sm:block">
            <p className="font-semibold text-[rgb(var(--text-primary))]">{job.pages_crawled}</p>
            <p>pages</p>
          </div>
          <div className="text-center hidden sm:block">
            <p className="font-semibold text-brand-500">{job.pages_matched}</p>
            <p>matched</p>
          </div>
          <div className="text-center hidden md:block">
            <p>depth {job.max_depth}</p>
            <p>{formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          {job.status === 'running' && (
            <button onClick={stop} title="Stop"
              className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-amber-50 hover:text-amber-600 transition-colors dark:hover:bg-amber-900/20">
              <Square size={13} />
            </button>
          )}
          <button onClick={remove} title="Delete"
            className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-red-50 hover:text-red-500 transition-colors dark:hover:bg-red-900/20">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Progress bar */}
      {(job.status === 'running' || job.pages_crawled > 0) && (
        <div className="h-0.5 w-full bg-[rgb(var(--surface-2))]">
          <motion.div
            className={clsx('h-full', job.status === 'complete' ? 'bg-emerald-500' : 'bg-brand-500')}
            animate={{ width: `${Math.min(progress, 100)}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>
      )}

      {/* Error */}
      {job.status === 'failed' && job.error_message && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-900/10 text-xs text-red-600 dark:text-red-400">
          {job.error_message}
        </div>
      )}

      {/* Expanded pages */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[rgb(var(--border))]"
          >
            <div className="p-3 flex items-center justify-between">
              <Toggle checked={matchedOnly} onChange={setMO} label="Matched pages only" />
              <button onClick={loadPages}
                className="btn-secondary !py-1 !px-2.5 text-xs">
                <RefreshCw size={11} /> Refresh
              </button>
            </div>

            {pagesLoading ? (
              <div className="space-y-1.5 p-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="skeleton h-10 w-full rounded-xl" />
                ))}
              </div>
            ) : pages.length === 0 ? (
              <p className="px-4 pb-4 text-xs text-[rgb(var(--text-muted))]">
                {job.pages_crawled === 0 ? 'Crawl not started yet.' : 'No pages found for this filter.'}
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[rgb(var(--surface))]">
                    <tr className="border-b border-[rgb(var(--border))] text-[rgb(var(--text-muted))]">
                      <th className="px-4 py-2 text-left font-medium">URL</th>
                      <th className="px-3 py-2 text-left font-medium">Status</th>
                      <th className="px-3 py-2 text-left font-medium">Depth</th>
                      <th className="px-3 py-2 text-left font-medium">Links</th>
                      <th className="px-3 py-2 text-left font-medium">Hits</th>
                      <th className="px-3 py-2 text-left font-medium">Crawled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((p) => (
                      <tr key={p.id}
                        className="border-b border-[rgb(var(--border))] last:border-0
                                   hover:bg-[rgb(var(--surface-2))] transition-colors">
                        <td className="px-4 py-2 max-w-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-mono text-[10px] text-[rgb(var(--text-secondary))]">
                              {p.url.replace(/^https?:\/\/[^/]+/, '')||'/'}
                            </span>
                            <a href={p.url} target="_blank" rel="noopener noreferrer"
                              className="shrink-0 text-[rgb(var(--text-muted))] hover:text-brand-500 transition-colors">
                              <ExternalLink size={10} />
                            </a>
                          </div>
                          {p.title && (
                            <p className="truncate text-[rgb(var(--text-primary))] font-medium">{p.title}</p>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <span className={clsx(
                            'font-medium',
                            p.status_code && p.status_code < 300 ? 'text-emerald-500' :
                            p.status_code && p.status_code < 500 ? 'text-amber-500' : 'text-red-500'
                          )}>
                            {p.status_code ?? '—'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[rgb(var(--text-muted))]">{p.depth}</td>
                        <td className="px-3 py-2 text-[rgb(var(--text-muted))]">{p.links_found}</td>
                        <td className="px-3 py-2">
                          {p.keywords_matched > 0 ? (
                            <span className="badge badge-high">{p.keywords_matched}</span>
                          ) : (
                            <span className="text-[rgb(var(--text-muted))]">0</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[rgb(var(--text-muted))] whitespace-nowrap">
                          {format(new Date(p.crawled_at), 'HH:mm:ss')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Spider() {
  const [jobs, setJobs]     = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)

  const load = async () => {
    try {
      setJobs(await spiderApi.listJobs())
    } catch {
      toast.error('Failed to load crawl jobs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const running = jobs.filter((j) => j.status === 'running').length

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-[rgb(var(--text-secondary))]">
          {jobs.length} job{jobs.length !== 1 ? 's' : ''}
          {running > 0 && (
            <span className="ml-2 badge badge-new animate-pulse-soft">{running} running</span>
          )}
        </div>
        <button onClick={() => setShowNew(true)} className="btn-primary">
          <Plus size={14} /> New Crawl
        </button>
      </div>

      {/* Summary cards */}
      {jobs.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: 'Total Jobs',    value: jobs.length },
            { label: 'Pages Crawled', value: jobs.reduce((s, j) => s + j.pages_crawled, 0) },
            { label: 'Pages Matched', value: jobs.reduce((s, j) => s + j.pages_matched, 0) },
            { label: 'TOR Jobs',      value: jobs.filter((j) => j.use_tor).length },
          ].map((s) => (
            <Card key={s.label} className="!py-3">
              <p className="text-xs text-[rgb(var(--text-muted))]">{s.label}</p>
              <p className="text-xl font-semibold mt-0.5">{s.value}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Jobs list */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="skeleton h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={<Globe size={28} />}
          title="No crawl jobs yet"
          description="Add a domain or URL to start spidering. The crawler will follow links, extract content, and flag keyword matches."
          action={
            <button onClick={() => setShowNew(true)} className="btn-primary">
              <Plus size={14} /> Start your first crawl
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <JobRow key={job.id} job={job} onRefresh={load} />
          ))}
        </div>
      )}

      <Modal open={showNew} onClose={() => setShowNew(false)} title="New Crawl Job" size="md">
        <NewJobModal onCreated={load} onClose={() => setShowNew(false)} />
      </Modal>
    </div>
  )
}
