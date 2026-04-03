import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts'
import { format as fmtDate, parseISO } from 'date-fns'
import {
  Globe, Plus, Square, Trash2, ExternalLink, ChevronDown, ChevronRight,
  RefreshCw, CheckCircle, AlertTriangle, Clock, Shield, Eye, EyeOff,
  Layers, KeyRound, Pencil, Copy, History, FileSearch, Tag, Search,
} from 'lucide-react'
import { Card, StatCard, SkeletonCard } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { Toggle } from '../components/ui/Toggle'
import { RiskBadge } from '../components/ui/RiskBadge'
import { EmptyState } from '../components/ui/EmptyState'
import { spiderApi, assetsApi, findingsApi, torApi, keywordsApi } from '../lib/api'
import { useUIStore } from '../lib/store'
import toast from 'react-hot-toast'
import { clsx } from 'clsx'
import { formatDistanceToNow } from 'date-fns'

// ── Types ──────────────────────────────────────────────────────────────────────

type Status   = 'pending' | 'running' | 'complete' | 'failed' | 'stopped'
type Sentiment = 'positive' | 'negative' | 'neutral'
type AssetType = 'credential' | 'domain'

interface Job {
  id: string; seed_url: string; domain: string; status: Status
  max_depth: number; max_pages: number; use_tor: boolean
  pagination_same_depth: boolean
  pages_crawled: number; pages_matched: number; error_message?: string
  started_at?: string; finished_at?: string; created_at: string
}
interface Asset {
  id: string; asset_type: AssetType; label: string
  site_url?: string; username?: string; has_password: boolean
  domain?: string; notes?: string; created_at: string
}
interface MatchedSnippet { keyword: string; category: string; snippet: string; confidence: number }

const STATUS_CFG: Record<Status, { label: string; cls: string; icon: typeof Clock }> = {
  pending:  { label: 'Pending',  cls: 'text-[rgb(var(--text-muted))]', icon: Clock },
  running:  { label: 'Running',  cls: 'text-brand-500',                icon: RefreshCw },
  complete: { label: 'Complete', cls: 'text-emerald-500',              icon: CheckCircle },
  failed:   { label: 'Failed',   cls: 'text-red-500',                  icon: AlertTriangle },
  stopped:  { label: 'Stopped',  cls: 'text-amber-500',                icon: Square },
}

const SENTIMENT_CFG: Record<Sentiment, { label: string; cls: string }> = {
  positive: { label: 'Positive', cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' },
  negative: { label: 'Negative', cls: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400' },
  neutral:  { label: 'Neutral',  cls: 'bg-[rgb(var(--surface-2))] text-[rgb(var(--text-muted))]' },
}

// ── Small shared components ────────────────────────────────────────────────────

function SentimentBadge({ label }: { label: Sentiment }) {
  const cfg = SENTIMENT_CFG[label] ?? SENTIMENT_CFG.neutral
  return <span className={clsx('badge text-[10px]', cfg.cls)}>{cfg.label}</span>
}

// ── New Crawl Modal ────────────────────────────────────────────────────────────

function NewCrawlModal({
  prefillUrl, onCreated, onClose,
}: { prefillUrl?: string; onCreated: () => void; onClose: () => void }) {
  const { torEnabled } = useUIStore()
  const [url, setUrl]       = useState(prefillUrl ?? '')
  const [depth, setDepth]   = useState(3)
  const [pages, setPages]   = useState(100)
  const [useTor, setUseTor] = useState(torEnabled)
  const [psd, setPsd]       = useState(true)
  const [assets, setAssets] = useState<any[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([
      assetsApi.list({ asset_type: 'domain' }),
      assetsApi.list({ asset_type: 'credential' }),
    ]).then(([d, c]) => setAssets([...d, ...c])).catch(() => {})
  }, [])

  const isOnion = url.includes('.onion')

  const submit = async () => {
    if (!url.trim()) return
    setSaving(true)
    try {
      await spiderApi.start({ seed_url: url, max_depth: depth, max_pages: pages,
        use_tor: useTor || isOnion, pagination_same_depth: psd })
      toast.success('Crawl started')
      onCreated(); onClose()
    } catch { toast.error('Failed to start crawl') }
    finally { setSaving(false) }
  }

  return (
    <div className="space-y-4">
      {assets.length > 0 && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Saved assets</label>
          <div className="flex flex-wrap gap-1.5">
            {assets.map((a) => {
              const val = a.site_url || (a.domain ? `https://${a.domain}` : '')
              if (!val) return null
              return (
                <button key={a.id} onClick={() => setUrl(val)}
                  className="rounded-lg border border-[rgb(var(--border))] px-2.5 py-1 text-xs hover:border-brand-400 hover:text-brand-500 transition-colors">
                  {a.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">URL or Domain</label>
        <input className="input font-mono" placeholder="https://example.com or site.onion"
          value={url} onChange={(e) => setUrl(e.target.value)} />
        {isOnion && <p className="mt-1 text-xs text-purple-500">.onion — TOR enabled automatically</p>}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Link Depth: <span className="text-[rgb(var(--text-primary))] font-semibold">{depth}</span>
          </label>
          <input type="range" min={1} max={10} value={depth} onChange={(e) => setDepth(Number(e.target.value))}
            className="w-full accent-brand-500" />
          <div className="flex justify-between text-xs text-[rgb(var(--text-muted))] mt-0.5">
            <span>1 — surface</span><span>10 — deep</span>
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Max Pages: <span className="text-[rgb(var(--text-primary))] font-semibold">{pages}</span>
          </label>
          <input type="range" min={10} max={500} step={10} value={pages} onChange={(e) => setPages(Number(e.target.value))}
            className="w-full accent-brand-500" />
          <div className="flex justify-between text-xs text-[rgb(var(--text-muted))] mt-0.5">
            <span>10</span><span>500</span>
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-[rgb(var(--surface-2))] p-3 text-xs text-[rgb(var(--text-secondary))] space-y-1.5">
        <p className="font-medium text-[rgb(var(--text-primary))]">How depth works</p>
        <p>Depth counts link-hops from the seed URL. A page 3 links deep = depth 3.</p>
        <div className="flex items-start gap-2 pt-0.5">
          <Toggle checked={psd} onChange={setPsd} />
          <div>
            <p className="font-medium text-[rgb(var(--text-primary))]">Pagination doesn't count as depth</p>
            <p>Numbered pages (<span className="font-mono">?page=2</span>, <span className="font-mono">/page/3</span>) are treated as the same depth as their parent.</p>
          </div>
        </div>
      </div>

      <Toggle checked={useTor || isOnion} onChange={setUseTor} disabled={isOnion} label="Route through TOR" />

      <div className="flex gap-2 pt-1">
        <button onClick={submit} disabled={saving || !url.trim()} className="btn-primary flex-1">
          {saving ? 'Starting…' : 'Start Crawl'}
        </button>
        <button onClick={onClose} className="btn-secondary">Cancel</button>
      </div>
    </div>
  )
}

// ── Page Row (snippets + sentiment expand) ────────────────────────────────────

function PageRow({ page }: { page: any }) {
  const [expanded, setExpanded] = useState(false)
  const snippets: MatchedSnippet[] = page.matched_snippets
    ? (() => { try { return JSON.parse(page.matched_snippets) } catch { return [] } })()
    : []
  const hasDetail = snippets.length > 0

  return (
    <>
      <tr onClick={() => hasDetail && setExpanded((v) => !v)}
        className={clsx('border-b border-[rgb(var(--border))] last:border-0 transition-colors',
          hasDetail ? 'cursor-pointer hover:bg-[rgb(var(--surface-2))]' : 'hover:bg-[rgb(var(--surface-2))]')}>
        <td className="px-4 py-2 max-w-xs">
          <div className="flex items-center gap-1.5">
            {hasDetail && <span className="shrink-0 text-[rgb(var(--text-muted))]">
              {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
            </span>}
            <span className="truncate font-mono text-[10px] text-[rgb(var(--text-secondary))]">
              {page.url.replace(/^https?:\/\/[^/]+/, '') || '/'}
            </span>
            <a href={page.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
              className="shrink-0 text-[rgb(var(--text-muted))] hover:text-brand-500 transition-colors">
              <ExternalLink size={10} />
            </a>
          </div>
          {page.title && <p className="truncate text-[rgb(var(--text-primary))] font-medium pl-4">{page.title}</p>}
        </td>
        <td className="px-3 py-2">
          <span className={clsx('font-medium',
            page.status_code && page.status_code < 300 ? 'text-emerald-500' :
            page.status_code && page.status_code < 500 ? 'text-amber-500' : 'text-red-500')}>
            {page.status_code ?? '—'}
          </span>
        </td>
        <td className="px-3 py-2 text-[rgb(var(--text-muted))]">{page.depth}</td>
        <td className="px-3 py-2 text-[rgb(var(--text-muted))]">{page.links_found}</td>
        <td className="px-3 py-2">
          {page.keywords_matched > 0
            ? <span className="badge badge-high">{page.keywords_matched}</span>
            : <span className="text-[rgb(var(--text-muted))]">0</span>}
        </td>
        <td className="px-3 py-2">
          {page.sentiment_label
            ? <SentimentBadge label={page.sentiment_label as Sentiment} />
            : <span className="text-[rgb(var(--text-muted))]">—</span>}
        </td>
      </tr>

      {expanded && snippets.length > 0 && (
        <tr className="bg-[rgb(var(--surface-2))]">
          <td colSpan={6} className="px-6 py-3">
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))] mb-1">
                Matched snippets
                {page.sentiment_score != null && (
                  <span className="ml-2 font-normal normal-case">
                    · sentiment: <span className={clsx('font-semibold',
                      page.sentiment_score > 0 ? 'text-emerald-500' :
                      page.sentiment_score < 0 ? 'text-red-500' : 'text-[rgb(var(--text-muted))]')}>
                      {page.sentiment_score > 0 ? '+' : ''}{page.sentiment_score}
                    </span>
                  </span>
                )}
              </p>
              {snippets.map((s, i) => (
                <div key={i} className="rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-2.5">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="badge badge-medium text-[9px]">{s.keyword}</span>
                    {s.category && <span className="text-[9px] text-[rgb(var(--text-muted))]">{s.category}</span>}
                    <span className="ml-auto text-[9px] text-[rgb(var(--text-muted))]">{s.confidence.toFixed(0)}% confidence</span>
                  </div>
                  <p className="text-[11px] text-[rgb(var(--text-secondary))] leading-relaxed font-mono whitespace-pre-wrap break-words">{s.snippet}</p>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// ── Job Run Row (inside DomainCard history tab) ────────────────────────────────

function JobRunRow({ job, onRefresh }: { job: Job; onRefresh: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [pages, setPages]       = useState<any[]>([])
  const [pagesLoading, setPL]   = useState(false)
  const [matchedOnly, setMO]    = useState(false)

  const loadPages = async () => {
    setPL(true)
    try { setPages(await spiderApi.pages(job.id, { limit: 100, matched_only: matchedOnly })) }
    finally { setPL(false) }
  }

  // Initial load + re-load on filter change
  useEffect(() => { if (expanded) loadPages() }, [expanded, matchedOnly])

  // Auto-refresh every 3 s while the job is running and the row is open
  useEffect(() => {
    if (!expanded || job.status !== 'running') return
    const iv = setInterval(loadPages, 3000)
    return () => clearInterval(iv)
  }, [expanded, job.status])

  const stop = async () => {
    try { await spiderApi.stopJob(job.id); onRefresh() }
    catch { toast.error('Failed to stop') }
  }

  const remove = async () => {
    if (!confirm('Delete this crawl run and all its pages?')) return
    try { await spiderApi.deleteJob(job.id); onRefresh() }
    catch { toast.error('Failed to delete') }
  }

  const cfg  = STATUS_CFG[job.status]
  const Icon = cfg.icon
  const pct  = job.max_pages > 0 ? Math.min((job.pages_crawled / job.max_pages) * 100, 100) : 0

  return (
    <div className="border-b border-[rgb(var(--border))] last:border-0">
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-[rgb(var(--surface-2))] transition-colors select-none"
        onClick={() => setExpanded((v) => !v)}>
        <span className="text-[rgb(var(--text-muted))] shrink-0">
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={clsx('flex items-center gap-1 text-xs font-medium', cfg.cls)}>
              <Icon size={11} className={job.status === 'running' ? 'animate-spin' : ''} />
              {cfg.label}
            </span>
            {job.use_tor && <span className="badge bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400 text-[9px]">TOR</span>}
            <span className="text-[10px] text-[rgb(var(--text-muted))]">depth {job.max_depth}</span>
          </div>
          {job.status === 'running' && (
            <div className="mt-1 h-0.5 w-full rounded-full bg-[rgb(var(--surface-2))]">
              <motion.div className="h-full rounded-full bg-brand-500" animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
            </div>
          )}
          {job.status === 'failed' && job.error_message && (
            <p className="text-[10px] text-red-500 mt-0.5 truncate">{job.error_message}</p>
          )}
        </div>

        <div className="shrink-0 text-right text-xs text-[rgb(var(--text-muted))] hidden sm:block">
          <p><span className="font-semibold text-[rgb(var(--text-primary))]">{job.pages_crawled}</span> pages</p>
          <p><span className="font-semibold text-brand-500">{job.pages_matched}</span> hits</p>
        </div>

        <div className="shrink-0 text-xs text-[rgb(var(--text-muted))] hidden md:block whitespace-nowrap">
          {formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}
        </div>

        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          {job.status === 'running' && (
            <button onClick={stop} title="Stop"
              className="rounded-lg p-1 text-[rgb(var(--text-muted))] hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-900/20 transition-colors">
              <Square size={12} />
            </button>
          )}
          <button onClick={remove} title="Delete run"
            className="rounded-lg p-1 text-[rgb(var(--text-muted))] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 transition-colors">
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[rgb(var(--border))] bg-[rgb(var(--surface-2))]">
            <div className="p-3 flex items-center justify-between gap-4">
              <Toggle checked={matchedOnly} onChange={setMO} label="Matched pages only" />
              <button onClick={loadPages} className="btn-secondary !py-1 !px-2.5 text-xs">
                <RefreshCw size={11} /> Refresh
              </button>
            </div>

            {pagesLoading ? (
              <div className="space-y-1.5 p-3">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-10 w-full rounded-xl" />)}
              </div>
            ) : pages.length === 0 ? (
              <p className="px-4 pb-4 text-xs text-[rgb(var(--text-muted))]">
                {job.pages_crawled === 0 ? 'Crawl starting…' : 'No pages for this filter.'}
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[rgb(var(--surface))] border-b border-[rgb(var(--border))]">
                    <tr className="text-[rgb(var(--text-muted))]">
                      <th className="px-4 py-2 text-left font-medium">URL</th>
                      <th className="px-3 py-2 text-left font-medium">Status</th>
                      <th className="px-3 py-2 text-left font-medium">Depth</th>
                      <th className="px-3 py-2 text-left font-medium">Links</th>
                      <th className="px-3 py-2 text-left font-medium">Hits</th>
                      <th className="px-3 py-2 text-left font-medium">Sentiment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((p: any) => <PageRow key={p.id} page={p} />)}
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

// ── Domain Sparkline ─────────────────────────────────────────────────────────

function DomainSparkline({ jobs }: { jobs: Job[] }) {
  // One data point per run, oldest → newest
  const data = [...jobs].reverse().map((j, i) => ({
    run: i + 1,
    pages: j.pages_crawled,
    hits:  j.pages_matched,
    label: formatDistanceToNow(new Date(j.created_at), { addSuffix: true }),
  }))

  if (data.length < 2) return null

  return (
    <div className="px-4 pb-3 pt-1">
      <p className="text-[10px] uppercase tracking-wide font-semibold text-[rgb(var(--text-muted))] mb-1.5">
        Crawl history — pages &amp; hits per run
      </p>
      <ResponsiveContainer width="100%" height={80}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -28, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
          <XAxis dataKey="run" tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false} />
          <YAxis tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false} />
          <Tooltip
            contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 11 }}
            formatter={(v: any, name: string) => [v, name === 'pages' ? 'Pages crawled' : 'Keyword hits']}
            labelFormatter={(i) => data[i - 1]?.label ?? `Run ${i}`}
          />
          <Line type="monotone" dataKey="pages" stroke="rgb(var(--brand-500,99 102 241))"
            strokeWidth={1.5} dot={false} />
          <Line type="monotone" dataKey="hits" stroke="#f59e0b"
            strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// ── Domain Card ───────────────────────────────────────────────────────────────

function DomainCard({ domain, jobs, onRefresh, onCrawl }: {
  domain: string
  jobs: Job[]
  onRefresh: () => void
  onCrawl: (url: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [tab, setTab]           = useState<'history' | 'findings'>('history')
  const [findings, setFindings] = useState<any[]>([])
  const [findingsLoading, setFL] = useState(false)

  const latest      = jobs[0]
  const totalPages  = jobs.reduce((s, j) => s + j.pages_crawled, 0)
  const totalHits   = jobs.reduce((s, j) => s + j.pages_matched, 0)
  const usedTor     = jobs.some((j) => j.use_tor)
  const isRunning   = jobs.some((j) => j.status === 'running')
  const latestCfg   = STATUS_CFG[latest.status]
  const LatestIcon  = latestCfg.icon

  const loadFindings = async () => {
    setFL(true)
    try { setFindings(await findingsApi.list({ source: `spider:${domain}`, limit: 50 })) }
    catch { toast.error('Failed to load findings') }
    finally { setFL(false) }
  }

  useEffect(() => {
    if (expanded && tab === 'findings' && findings.length === 0) loadFindings()
  }, [expanded, tab])

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 cursor-pointer select-none hover:bg-[rgb(var(--surface-2))] transition-colors"
        onClick={() => setExpanded((v) => !v)}>
        <span className="text-[rgb(var(--text-muted))] shrink-0">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-semibold">{domain}</span>
            {usedTor && <span className="badge bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400">TOR</span>}
            <span className={clsx('flex items-center gap-1 text-xs font-medium', latestCfg.cls)}>
              <LatestIcon size={11} className={isRunning ? 'animate-spin' : ''} />
              {latestCfg.label}
            </span>
          </div>
          <p className="text-xs text-[rgb(var(--text-muted))] mt-0.5">
            {jobs.length} run{jobs.length !== 1 ? 's' : ''} · last {formatDistanceToNow(new Date(latest.created_at), { addSuffix: true })}
          </p>
        </div>

        <div className="flex items-center gap-5 shrink-0 text-xs text-[rgb(var(--text-secondary))]">
          <div className="text-center hidden sm:block">
            <p className="font-semibold text-[rgb(var(--text-primary))]">{totalPages.toLocaleString()}</p>
            <p>pages</p>
          </div>
          <div className="text-center hidden sm:block">
            <p className="font-semibold text-brand-500">{totalHits}</p>
            <p>hits</p>
          </div>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onCrawl(`https://${domain}`) }}
          className="shrink-0 btn-secondary !py-1 !px-3 text-xs"
          title="Start new crawl for this domain"
        >
          <Plus size={11} /> Crawl
        </button>
      </div>

      {/* Running progress bar */}
      {isRunning && (() => {
        const running = jobs.find((j) => j.status === 'running')!
        const pct = running.max_pages > 0 ? Math.min((running.pages_crawled / running.max_pages) * 100, 100) : 0
        return (
          <div className="h-0.5 w-full bg-[rgb(var(--surface-2))]">
            <motion.div className="h-full bg-brand-500" animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
          </div>
        )
      })()}

      {/* Sparkline — shown when ≥2 runs exist and card is not expanded */}
      {jobs.length >= 2 && !expanded && (
        <DomainSparkline jobs={jobs} />
      )}

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[rgb(var(--border))]">

            {/* Tabs */}
            <div className="flex gap-0 border-b border-[rgb(var(--border))]">
              {([
                { id: 'history',  label: 'Crawl History', icon: History,     count: jobs.length },
                { id: 'findings', label: 'Findings',       icon: FileSearch,  count: null },
              ] as const).map(({ id, label, icon: Icon, count }) => (
                <button key={id} onClick={() => setTab(id)}
                  className={clsx(
                    'flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium transition-all border-b-2 -mb-px',
                    tab === id
                      ? 'border-brand-500 text-brand-500'
                      : 'border-transparent text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]'
                  )}>
                  <Icon size={12} />
                  {label}
                  {count !== null && (
                    <span className={clsx('badge text-[10px]', tab === id ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30' : '')}>
                      {count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* History tab */}
            {tab === 'history' && (
              <div className="divide-y divide-[rgb(var(--border))]">
                {jobs.map((job) => <JobRunRow key={job.id} job={job} onRefresh={onRefresh} />)}
              </div>
            )}

            {/* Findings tab */}
            {tab === 'findings' && (
              <div className="p-4">
                {findingsLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-12 w-full rounded-xl" />)}
                  </div>
                ) : findings.length === 0 ? (
                  <p className="text-xs text-[rgb(var(--text-muted))] py-4 text-center">
                    No findings for this domain yet. Run a crawl with active keywords to detect matches.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {findings.map((f: any) => (
                      <div key={f.id} className="flex items-start gap-3 rounded-xl border border-[rgb(var(--border))] p-3">
                        <RiskBadge level={f.risk_level} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{f.title || f.source_url}</p>
                          {f.snippet && (
                            <p className="text-xs text-[rgb(var(--text-secondary))] mt-0.5 line-clamp-2 font-mono">{f.snippet}</p>
                          )}
                          {f.source_url && (
                            <a href={f.source_url} target="_blank" rel="noopener noreferrer"
                              className="text-[10px] text-brand-500 hover:underline font-mono truncate block mt-1">
                              {f.source_url}
                            </a>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[10px] text-[rgb(var(--text-muted))] whitespace-nowrap">
                            {formatDistanceToNow(new Date(f.found_at), { addSuffix: true })}
                          </p>
                          {f.match_confidence != null && (
                            <p className="text-[10px] text-[rgb(var(--text-muted))]">{Math.round(f.match_confidence)}% conf.</p>
                          )}
                        </div>
                      </div>
                    ))}
                    <button onClick={loadFindings}
                      className="btn-secondary !py-1 !px-3 text-xs w-full justify-center mt-2">
                      <RefreshCw size={11} /> Reload findings
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Keywords Summary Panel ────────────────────────────────────────────────────

function KeywordsSummaryPanel() {
  const [open, setOpen]       = useState(true)
  const [kwStats, setKwStats] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    try { setKwStats(await keywordsApi.stats()) }
    catch { toast.error('Failed to load keyword stats') }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const active   = kwStats.filter((k) => k.is_active)
  const inactive = kwStats.filter((k) => !k.is_active)
  const totalHits = kwStats.reduce((s, k) => s + k.hit_count, 0)

  return (
    <div className="card overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-[rgb(var(--surface-2))] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <Tag size={15} className="text-[rgb(var(--text-muted))]" />
          <span className="text-sm font-medium">Keywords</span>
          {kwStats.length > 0 && (
            <span className="badge badge-new text-[10px]">{active.length} active</span>
          )}
          {totalHits > 0 && (
            <span className="badge badge-high text-[10px]">{totalHits} hits</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => { e.stopPropagation(); load() }}
            className="rounded-lg p-1 text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))] transition-colors"
            title="Refresh"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          </button>
          {open ? <ChevronDown size={14} className="text-[rgb(var(--text-muted))]" />
                 : <ChevronRight size={14} className="text-[rgb(var(--text-muted))]" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[rgb(var(--border))]">

            {loading && kwStats.length === 0 ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-10 w-full rounded-xl" />)}
              </div>
            ) : kwStats.length === 0 ? (
              <div className="p-6 text-center text-xs text-[rgb(var(--text-muted))]">
                <Search size={20} className="mx-auto mb-2 opacity-30" />
                No keywords yet — add them in the Keywords tab.
              </div>
            ) : (
              <div className="divide-y divide-[rgb(var(--border))]">
                {/* Active keywords */}
                {active.length > 0 && (
                  <>
                    <div className="px-4 py-2 bg-[rgb(var(--surface-2))]">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
                        Active — {active.length} keyword{active.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                    {active.map((kw) => (
                      <KeywordStatRow key={kw.id} kw={kw} />
                    ))}
                  </>
                )}
                {/* Inactive keywords */}
                {inactive.length > 0 && (
                  <>
                    <div className="px-4 py-2 bg-[rgb(var(--surface-2))]">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
                        Inactive — {inactive.length} keyword{inactive.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                    {inactive.map((kw) => (
                      <KeywordStatRow key={kw.id} kw={kw} />
                    ))}
                  </>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function KeywordStatRow({ kw }: { kw: any }) {
  const hasHits = kw.hit_count > 0
  return (
    <div className={clsx(
      'flex items-center gap-3 px-4 py-3 transition-colors',
      !kw.is_active && 'opacity-50',
    )}>
      {/* Active dot */}
      <span className={clsx(
        'h-2 w-2 rounded-full shrink-0',
        !kw.is_active ? 'bg-[rgb(var(--border))]' :
        hasHits ? 'bg-amber-400 animate-pulse-soft' : 'bg-emerald-400',
      )} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-sm font-medium">{kw.term}</span>
          {kw.category && (
            <span className="badge text-[9px] bg-[rgb(var(--surface-2))] text-[rgb(var(--text-muted))]">
              {kw.category}
            </span>
          )}
        </div>
        {kw.last_found_at && (
          <p className="text-[10px] text-[rgb(var(--text-muted))] mt-0.5">
            Last found {formatDistanceToNow(new Date(kw.last_found_at), { addSuffix: true })}
          </p>
        )}
      </div>

      <div className="shrink-0 text-right">
        {hasHits ? (
          <span className={clsx(
            'badge font-semibold text-xs',
            kw.hit_count >= 10 ? 'badge-high' :
            kw.hit_count >= 3  ? 'badge-medium' : 'badge-low',
          )}>
            {kw.hit_count} hit{kw.hit_count !== 1 ? 's' : ''}
          </span>
        ) : (
          <span className="text-[10px] text-[rgb(var(--text-muted))]">No hits</span>
        )}
      </div>
    </div>
  )
}

// ── Asset Form (credential / domain) ──────────────────────────────────────────

function AssetForm({ initial, onSave, onCancel }: {
  initial?: Asset; onSave: (data: any) => void; onCancel: () => void
}) {
  const [type, setType]         = useState<AssetType>(initial?.asset_type ?? 'credential')
  const [label, setLabel]       = useState(initial?.label ?? '')
  const [siteUrl, setSiteUrl]   = useState(initial?.site_url ?? '')
  const [username, setUsername] = useState(initial?.username ?? '')
  const [password, setPassword] = useState('')
  const [domain, setDomain]     = useState(initial?.domain ?? '')
  const [notes, setNotes]       = useState(initial?.notes ?? '')
  const [showPass, setShowPass] = useState(false)

  const submit = () => {
    const data: any = { asset_type: type, label, notes: notes || null }
    if (type === 'credential') {
      data.site_url = siteUrl || null
      data.username = username || null
      data.domain   = domain || null
      if (password) data.password = password
    } else {
      data.domain = domain || null
    }
    onSave(data)
  }

  return (
    <div className="space-y-4">
      {!initial && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Type</label>
          <div className="flex rounded-xl bg-[rgb(var(--surface-2))] p-1 gap-1">
            {(['credential', 'domain'] as AssetType[]).map((t) => (
              <button key={t} onClick={() => setType(t)}
                className={clsx('flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-medium transition-all',
                  type === t
                    ? 'bg-[rgb(var(--surface))] text-[rgb(var(--text-primary))] shadow-card'
                    : 'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))]')}>
                {t === 'credential' ? <KeyRound size={13} /> : <Globe size={13} />}
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Label</label>
        <input className="input" placeholder="e.g. GitHub Production, Company Website"
          value={label} onChange={(e) => setLabel(e.target.value)} />
      </div>

      {type === 'credential' && (
        <>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Site URL</label>
            <input className="input" placeholder="https://github.com"
              value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Username / Email</label>
              <input className="input" placeholder="user@company.com"
                value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Password {initial?.has_password && <span className="text-[rgb(var(--text-muted))]">(blank to keep)</span>}
              </label>
              <div className="relative">
                <input className="input pr-9" type={showPass ? 'text' : 'password'}
                  placeholder={initial?.has_password ? '••••••••' : 'Enter password'}
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]">
                  {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
          {type === 'domain' ? 'Domain Name' : 'Domain (optional)'}
        </label>
        <input className="input font-mono" placeholder="company.com"
          value={domain} onChange={(e) => setDomain(e.target.value)} />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Notes (optional)</label>
        <textarea className="input resize-none h-16" placeholder="Any relevant context…"
          value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <div className="flex gap-2 pt-1">
        <button onClick={submit} disabled={!label.trim()} className="btn-primary flex-1">
          {initial ? 'Save Changes' : 'Add Asset'}
        </button>
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
      </div>
    </div>
  )
}

function PasswordCell({ asset }: { asset: Asset }) {
  const [revealed, setRevealed] = useState<string | null>(null)
  const [loading, setLoading]   = useState(false)

  const reveal = async () => {
    if (revealed !== null) { setRevealed(null); return }
    setLoading(true)
    try { setRevealed((await assetsApi.reveal(asset.id)).password ?? '') }
    catch { toast.error('Failed to reveal password') }
    finally { setLoading(false) }
  }

  if (!asset.has_password) return <span className="text-[rgb(var(--text-muted))] text-xs">—</span>

  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-xs">{revealed !== null ? revealed : '••••••••'}</span>
      <button onClick={reveal} disabled={loading}
        className="rounded p-0.5 text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))] transition-colors">
        {revealed !== null ? <EyeOff size={12} /> : <Eye size={12} />}
      </button>
      {revealed !== null && (
        <button onClick={() => navigator.clipboard.writeText(revealed!).then(() => toast.success('Copied'))}
          className="rounded p-0.5 text-[rgb(var(--text-muted))] hover:text-brand-500 transition-colors">
          <Copy size={12} />
        </button>
      )}
    </div>
  )
}

// ── Assets Panel ──────────────────────────────────────────────────────────────

function AssetsPanel({ onDomainAdded }: { onDomainAdded: () => void }) {
  const [open, setOpen]         = useState(false)
  const [assets, setAssets]     = useState<Asset[]>([])
  const [loading, setLoading]   = useState(false)
  const [showAdd, setShowAdd]   = useState(false)
  const [editing, setEditing]   = useState<Asset | null>(null)
  const [tab, setTab]           = useState<'credential' | 'domain'>('domain')

  const load = async () => {
    setLoading(true)
    try { setAssets(await assetsApi.list()) }
    catch { toast.error('Failed to load assets') }
    finally { setLoading(false) }
  }

  useEffect(() => { if (open && assets.length === 0) load() }, [open])

  const handleAdd = async (data: any) => {
    try {
      const a = await assetsApi.create(data)
      setAssets((p) => [a, ...p])
      setShowAdd(false)
      toast.success('Asset added')
      if (data.asset_type === 'domain') onDomainAdded()
    } catch { toast.error('Failed to add asset') }
  }

  const handleEdit = async (data: any) => {
    if (!editing) return
    try {
      const a = await assetsApi.update(editing.id, data)
      setAssets((p) => p.map((x) => (x.id === editing.id ? a : x)))
      setEditing(null)
      toast.success('Updated')
    } catch { toast.error('Failed to update') }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this asset?')) return
    try {
      await assetsApi.delete(id)
      setAssets((p) => p.filter((x) => x.id !== id))
      toast.success('Deleted')
      onDomainAdded()
    } catch { toast.error('Failed to delete') }
  }

  const credentials = assets.filter((a) => a.asset_type === 'credential')
  const domains     = assets.filter((a) => a.asset_type === 'domain')
  const shown       = tab === 'credential' ? credentials : domains

  return (
    <div className="card overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-[rgb(var(--surface-2))] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <KeyRound size={15} className="text-[rgb(var(--text-muted))]" />
          <span className="text-sm font-medium">Assets & Credentials</span>
          <span className="badge badge-new text-[10px]">{assets.length || ''}</span>
        </div>
        {open ? <ChevronDown size={14} className="text-[rgb(var(--text-muted))]" />
               : <ChevronRight size={14} className="text-[rgb(var(--text-muted))]" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[rgb(var(--border))]">

            <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-[rgb(var(--border))]">
              <div className="flex gap-1 rounded-xl bg-[rgb(var(--surface-2))] p-1">
                {([['domain', 'Domains', domains.length], ['credential', 'Credentials', credentials.length]] as const).map(([t, lbl, count]) => (
                  <button key={t} onClick={() => setTab(t)}
                    className={clsx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                      tab === t
                        ? 'bg-[rgb(var(--surface))] text-[rgb(var(--text-primary))] shadow-card'
                        : 'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))]')}>
                    {t === 'domain' ? <Globe size={11} /> : <KeyRound size={11} />}
                    {lbl}
                    <span className="badge text-[9px]">{count}</span>
                  </button>
                ))}
              </div>
              <button onClick={() => setShowAdd(true)} className="btn-primary !py-1.5 !px-3 text-xs">
                <Plus size={12} /> Add
              </button>
            </div>

            {loading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-10 w-full rounded-xl" />)}
              </div>
            ) : shown.length === 0 ? (
              <p className="p-6 text-xs text-center text-[rgb(var(--text-muted))]">
                No {tab}s yet. Add one above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[rgb(var(--border))] text-xs text-[rgb(var(--text-muted))]">
                      <th className="px-4 py-2.5 text-left font-medium">Label</th>
                      {tab === 'credential' ? (
                        <>
                          <th className="px-4 py-2.5 text-left font-medium">Site</th>
                          <th className="px-4 py-2.5 text-left font-medium">Username</th>
                          <th className="px-4 py-2.5 text-left font-medium">Password</th>
                          <th className="px-4 py-2.5 text-left font-medium">Domain</th>
                        </>
                      ) : (
                        <>
                          <th className="px-4 py-2.5 text-left font-medium">Domain</th>
                          <th className="px-4 py-2.5 text-left font-medium">Notes</th>
                        </>
                      )}
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((a) => (
                      <tr key={a.id}
                        className="border-b border-[rgb(var(--border))] last:border-0 hover:bg-[rgb(var(--surface-2))] transition-colors">
                        <td className="px-4 py-3 font-medium">{a.label}</td>
                        {tab === 'credential' ? (
                          <>
                            <td className="px-4 py-3 max-w-[160px]">
                              {a.site_url
                                ? <a href={a.site_url} target="_blank" rel="noopener noreferrer"
                                    className="truncate block text-xs text-brand-500 hover:underline font-mono">{a.site_url}</a>
                                : <span className="text-[rgb(var(--text-muted))] text-xs">—</span>}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">{a.username ?? '—'}</td>
                            <td className="px-4 py-3"><PasswordCell asset={a} /></td>
                            <td className="px-4 py-3 font-mono text-xs text-[rgb(var(--text-secondary))]">{a.domain ?? '—'}</td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-3 font-mono text-sm text-brand-500">{a.domain ?? '—'}</td>
                            <td className="px-4 py-3 text-xs text-[rgb(var(--text-secondary))] max-w-xs truncate">{a.notes ?? '—'}</td>
                          </>
                        )}
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => setEditing(a)}
                              className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))] transition-colors">
                              <Pencil size={13} />
                            </button>
                            <button onClick={() => handleDelete(a.id)}
                              className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 transition-colors">
                              <Trash2 size={13} />
                            </button>
                          </div>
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

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Asset" size="md">
        <AssetForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Asset" size="md">
        {editing && <AssetForm initial={editing} onSave={handleEdit} onCancel={() => setEditing(null)} />}
      </Modal>
    </div>
  )
}

// ── Main Dashboard ─────────────────────────────────────────────────────────────

export function Dashboard() {
  const { torEnabled, setTorEnabled } = useUIStore()
  const [stats, setStats]     = useState<any>(null)
  const [jobs, setJobs]       = useState<Job[]>([])
  const [domains, setDomains] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [newUrl, setNewUrl]   = useState<string | undefined>()
  const [bulking, setBulking] = useState(false)
  const [torStatus, setTorStatus] = useState<{ connected: boolean; exit_ip: string | null; container_running?: boolean } | null>(null)
  const [torContainerBusy, setTorContainerBusy] = useState(false)

  const load = async () => {
    try {
      const [s, j, d] = await Promise.all([
        spiderApi.stats(),
        spiderApi.listJobs(),
        assetsApi.list({ asset_type: 'domain' }),
      ])
      setStats(s); setJobs(j); setDomains(d)
    } catch { toast.error('Failed to load dashboard') }
    finally { setLoading(false) }
  }

  const checkTor = async () => {
    try { setTorStatus(await torApi.status()) }
    catch { setTorStatus({ connected: false, exit_ip: null, container_running: false }) }
  }

  const toggleTorContainer = async () => {
    const isRunning = torStatus?.container_running !== false
    setTorContainerBusy(true)
    try {
      if (isRunning) {
        await torApi.stop()
        toast.success('TOR container stopped')
        setTorStatus({ connected: false, exit_ip: null, container_running: false })
      } else {
        await torApi.start()
        toast.success('TOR container started — bootstrapping…')
        // Re-check status after a short delay to let it boot
        setTimeout(checkTor, 3000)
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.detail ?? 'Failed to control TOR container')
    } finally {
      setTorContainerBusy(false)
    }
  }

  useEffect(() => {
    load(); checkTor()
    const iv = setInterval(() => {
      setJobs((prev) => { if (prev.some((j) => j.status === 'running')) load(); return prev })
    }, 5000)
    return () => clearInterval(iv)
  }, [])

  const crawlAllDomains = async () => {
    setBulking(true)
    try {
      const created: any[] = await spiderApi.bulkCrawl()
      toast.success(`Started ${created.length} crawl job${created.length !== 1 ? 's' : ''}`)
      load()
    } catch (e: any) {
      toast.error(e?.response?.data?.detail ?? 'No domain assets found')
    } finally { setBulking(false) }
  }

  const openCrawlFor = (url: string) => { setNewUrl(url); setShowNew(true) }

  // Group jobs by domain, sorted by most recently active
  const domainGroups: { domain: string; jobs: Job[] }[] = []
  const seen = new Set<string>()
  for (const job of jobs) {
    if (!seen.has(job.domain)) {
      seen.add(job.domain)
      domainGroups.push({ domain: job.domain, jobs: jobs.filter((j) => j.domain === job.domain) })
    }
  }

  const running = jobs.filter((j) => j.status === 'running')

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top row */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className={clsx('flex items-center gap-3 rounded-xl border px-4 py-2.5 transition-all',
          torStatus?.container_running === false
            ? 'border-[rgb(var(--border))] bg-[rgb(var(--surface))] opacity-60'
            : torEnabled
            ? 'border-purple-400/40 bg-purple-50 dark:bg-purple-900/20'
            : 'border-[rgb(var(--border))] bg-[rgb(var(--surface))]')}>
          <Shield size={15} className={torEnabled && torStatus?.container_running !== false ? 'text-purple-500' : 'text-[rgb(var(--text-muted))]'} />
          <div>
            <p className="text-xs font-semibold">TOR Routing</p>
            <p className="text-xs text-[rgb(var(--text-muted))]">
              {torStatus?.container_running === false
                ? 'Container stopped'
                : torStatus?.connected
                ? `Connected · exit ${torStatus.exit_ip}`
                : torEnabled ? 'Bootstrapping…' : 'Off — direct connections'}
            </p>
          </div>
          <Toggle checked={torEnabled} onChange={setTorEnabled} disabled={torStatus?.container_running === false} />
          <div className="h-4 w-px bg-[rgb(var(--border))]" />
          <button
            onClick={toggleTorContainer}
            disabled={torContainerBusy}
            title={torStatus?.container_running === false ? 'Start TOR container' : 'Stop TOR container'}
            className={clsx(
              'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all border',
              torStatus?.container_running === false
                ? 'border-emerald-400/40 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
                : 'border-red-300/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
            )}>
            {torContainerBusy
              ? <RefreshCw size={11} className="animate-spin" />
              : torStatus?.container_running === false
              ? <><CheckCircle size={11} /> Start</>
              : <><Square size={11} /> Stop</>}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {domains.length > 0 && (
            <button onClick={crawlAllDomains} disabled={bulking} className="btn-secondary">
              {bulking ? <><RefreshCw size={13} className="animate-spin" /> Starting…</>
                       : <><Layers size={13} /> Crawl all ({domains.length})</>}
            </button>
          )}
          <button onClick={() => { setNewUrl(undefined); setShowNew(true) }} className="btn-primary">
            <Plus size={14} /> New Crawl
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {loading ? Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} lines={2} />) : (
          <>
            <StatCard label="Domains"      value={stats?.domains_crawled ?? 0} icon={<Globe size={18} />} color="brand" />
            <StatCard label="Pages Crawled" value={stats?.total_pages ?? 0}    icon={<Eye size={18} />}   color="brand" />
            <StatCard label="Keyword Hits"  value={stats?.matched_pages ?? 0}  icon={<AlertTriangle size={18} />} color="amber" />
            <StatCard label="Active Jobs"   value={stats?.running_jobs ?? 0}
              sub={stats?.running_jobs ? 'Crawling now' : 'All idle'}
              icon={<RefreshCw size={18} className={stats?.running_jobs ? 'animate-spin' : ''} />}
              color={stats?.running_jobs ? 'red' : 'emerald'} />
            <StatCard label="Total Runs"    value={stats?.total_jobs ?? 0}     icon={<CheckCircle size={18} />} color="emerald" />
          </>
        )}
      </div>

      {/* Running now */}
      {running.length > 0 && (
        <Card className="!p-0 overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-[rgb(var(--border))]">
            <span className="h-2 w-2 rounded-full bg-brand-500 animate-pulse-soft" />
            <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
              Running now — {running.length} active crawl{running.length > 1 ? 's' : ''}
            </p>
          </div>
          <div className="divide-y divide-[rgb(var(--border))]">
            {running.map((job) => (
              <motion.div key={job.id} layout className="flex items-center gap-4 px-4 py-3">
                <RefreshCw size={13} className="text-brand-500 animate-spin shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium">{job.domain}</span>
                    {job.use_tor && <span className="badge bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400 text-[10px]">TOR</span>}
                  </div>
                  <div className="mt-1.5 h-1 w-full rounded-full bg-[rgb(var(--surface-2))]">
                    <motion.div className="h-full rounded-full bg-brand-500"
                      animate={{ width: `${Math.min((job.pages_crawled / job.max_pages) * 100, 100)}%` }}
                      transition={{ duration: 0.6 }} />
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs text-[rgb(var(--text-muted))]">
                  <p className="font-semibold text-[rgb(var(--text-primary))]">{job.pages_crawled} / {job.max_pages}</p>
                  <p>{job.pages_matched} hits</p>
                </div>
                <button onClick={async () => { await spiderApi.stopJob(job.id); load() }} title="Stop"
                  className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 transition-colors">
                  <Square size={13} />
                </button>
              </motion.div>
            ))}
          </div>
        </Card>
      )}

      {/* Domain cards */}
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
          Monitored Domains
        </p>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => <div key={i} className="skeleton h-16 w-full rounded-2xl" />)}
          </div>
        ) : domainGroups.length === 0 ? (
          <EmptyState
            icon={<Globe size={28} />}
            title="No crawls yet"
            description="Add a domain in Assets & Credentials below, then hit Crawl all — or start a custom crawl with New Crawl."
            action={<button onClick={() => { setNewUrl(undefined); setShowNew(true) }} className="btn-primary"><Plus size={14} /> Start first crawl</button>}
          />
        ) : (
          <div className="space-y-3">
            {domainGroups.map(({ domain, jobs: dJobs }) => (
              <DomainCard key={domain} domain={domain} jobs={dJobs} onRefresh={load} onCrawl={openCrawlFor} />
            ))}
          </div>
        )}
      </div>

      {/* Keywords summary */}
      <KeywordsSummaryPanel />

      {/* Assets panel */}
      <AssetsPanel onDomainAdded={load} />

      <Modal open={showNew} onClose={() => setShowNew(false)} title="New Crawl Job" size="md">
        <NewCrawlModal prefillUrl={newUrl} onCreated={load} onClose={() => setShowNew(false)} />
      </Modal>
    </div>
  )
}
