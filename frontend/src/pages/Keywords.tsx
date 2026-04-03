import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus, Tag, Pencil, Trash2, ChevronDown, ChevronRight,
  RefreshCw, ExternalLink, ThumbsUp, ThumbsDown, Minus,
} from 'lucide-react'
import {
  ResponsiveContainer, ComposedChart, Line, Bar, XAxis, YAxis,
  Tooltip, CartesianGrid, Legend,
} from 'recharts'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { Toggle } from '../components/ui/Toggle'
import { RiskBadge } from '../components/ui/RiskBadge'
import { EmptyState } from '../components/ui/EmptyState'
import { keywordsApi, findingsApi } from '../lib/api'
import toast from 'react-hot-toast'
import { clsx } from 'clsx'
import { formatDistanceToNow, parseISO, format } from 'date-fns'

// ── Types ──────────────────────────────────────────────────────────────────────

type SentimentLabel = 'positive' | 'negative' | 'neutral'

interface Finding {
  id: string
  keyword_id: string
  source: string
  source_url?: string
  title?: string
  snippet?: string
  risk_level: string
  risk_score: number
  match_confidence: number
  sentiment_score?: number
  sentiment_label?: SentimentLabel
  sentiment_corrected: boolean
  status: string
  found_at: string
}

const SENTIMENT_CFG: Record<SentimentLabel, { label: string; cls: string; icon: typeof ThumbsUp }> = {
  positive: { label: 'Positive', cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400', icon: ThumbsUp },
  negative: { label: 'Negative', cls: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',             icon: ThumbsDown },
  neutral:  { label: 'Neutral',  cls: 'bg-[rgb(var(--surface-2))] text-[rgb(var(--text-muted))]',                 icon: Minus },
}

const MATCH_TYPES = ['exact', 'regex', 'fuzzy']
const CATEGORIES  = ['credential', 'pii', 'financial', 'brand', 'domain', 'other']

// ── Keyword Form ──────────────────────────────────────────────────────────────

function KeywordForm({ initial, onSave, onCancel }: {
  initial?: any; onSave: (data: any) => void; onCancel: () => void
}) {
  const [form, setForm] = useState({
    term:            initial?.term            ?? '',
    match_type:      initial?.match_type      ?? 'fuzzy',
    fuzzy_threshold: initial?.fuzzy_threshold ?? 80,
    category:        initial?.category        ?? 'other',
    is_active:       initial?.is_active       ?? true,
    alert_on_match:  initial?.alert_on_match  ?? true,
  })
  const set = (k: string, v: any) => setForm((p) => ({ ...p, [k]: v }))

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Keyword / Pattern</label>
        <input className="input" placeholder="e.g. acme-corp, ^admin@.*\.com$"
          value={form.term} onChange={(e) => set('term', e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Match Type</label>
          <select className="input" value={form.match_type} onChange={(e) => set('match_type', e.target.value)}>
            {MATCH_TYPES.map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Category</label>
          <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
          </select>
        </div>
      </div>

      {form.match_type === 'fuzzy' && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Fuzzy Threshold: {form.fuzzy_threshold}%
          </label>
          <input type="range" min={50} max={100} step={5} value={form.fuzzy_threshold}
            onChange={(e) => set('fuzzy_threshold', Number(e.target.value))} className="w-full accent-brand-500" />
        </div>
      )}

      <div className="flex gap-6">
        <Toggle checked={form.is_active} onChange={(v) => set('is_active', v)} label="Active" />
        <Toggle checked={form.alert_on_match} onChange={(v) => set('alert_on_match', v)} label="Alert on match" />
      </div>

      <div className="flex gap-2 pt-2">
        <button onClick={() => onSave(form)} disabled={!form.term.trim()} className="btn-primary flex-1">
          {initial ? 'Save Changes' : 'Add Keyword'}
        </button>
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
      </div>
    </div>
  )
}

// ── Sentiment Corrector ───────────────────────────────────────────────────────

function SentimentCorrector({ finding, onCorrected }: {
  finding: Finding
  onCorrected: (updated: Finding) => void
}) {
  const [saving, setSaving] = useState<SentimentLabel | null>(null)
  const current = finding.sentiment_label as SentimentLabel | undefined

  const correct = async (label: SentimentLabel) => {
    setSaving(label)
    try {
      const updated = await findingsApi.updateSentiment(finding.id, label)
      toast.success(`Sentiment corrected to ${label}`)
      onCorrected(updated)
    } catch { toast.error('Failed to update sentiment') }
    finally { setSaving(null) }
  }

  return (
    <div className="flex items-center gap-1">
      <span className="text-[10px] text-[rgb(var(--text-muted))] mr-1">
        {finding.sentiment_corrected ? 'Corrected:' : 'Sentiment:'}
      </span>
      {(['positive', 'negative', 'neutral'] as SentimentLabel[]).map((lbl) => {
        const cfg = SENTIMENT_CFG[lbl]
        const Icon = cfg.icon
        const active = current === lbl
        return (
          <button key={lbl} onClick={() => correct(lbl)} disabled={!!saving}
            title={`Mark as ${lbl}`}
            className={clsx(
              'flex items-center gap-0.5 rounded-lg px-2 py-0.5 text-[10px] font-medium transition-all border',
              active
                ? clsx(cfg.cls, 'border-current')
                : 'border-transparent text-[rgb(var(--text-muted))] hover:border-[rgb(var(--border))] hover:text-[rgb(var(--text-primary))]'
            )}>
            {saving === lbl
              ? <RefreshCw size={9} className="animate-spin" />
              : <Icon size={9} />}
            {lbl}
          </button>
        )
      })}
    </div>
  )
}

// ── Finding Card ──────────────────────────────────────────────────────────────

function FindingCard({ finding: initialFinding }: { finding: Finding }) {
  const [finding, setFinding] = useState(initialFinding)
  const [expanded, setExpanded] = useState(false)

  const domain = finding.source.replace(/^spider:/, '')
  const sentimentCfg = finding.sentiment_label
    ? SENTIMENT_CFG[finding.sentiment_label as SentimentLabel]
    : null

  return (
    <div className={clsx(
      'rounded-xl border transition-all',
      finding.sentiment_label === 'negative'
        ? 'border-red-200 dark:border-red-800/40'
        : finding.sentiment_label === 'positive'
        ? 'border-emerald-200 dark:border-emerald-800/40'
        : 'border-[rgb(var(--border))]'
    )}>
      {/* Header */}
      <div className="flex items-start gap-3 p-3 cursor-pointer"
        onClick={() => setExpanded((v) => !v)}>
        <span className="shrink-0 mt-0.5 text-[rgb(var(--text-muted))]">
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <RiskBadge level={finding.risk_level as any} />
            {sentimentCfg && (
              <span className={clsx('badge text-[10px]', sentimentCfg.cls)}>
                {sentimentCfg.label}
                {finding.sentiment_corrected && ' ✓'}
              </span>
            )}
            {finding.sentiment_score != null && (
              <span className={clsx('text-[10px] font-mono font-semibold',
                finding.sentiment_score > 0 ? 'text-emerald-500' :
                finding.sentiment_score < 0 ? 'text-red-500' : 'text-[rgb(var(--text-muted))]')}>
                {finding.sentiment_score > 0 ? '+' : ''}{finding.sentiment_score.toFixed(3)}
              </span>
            )}
            <span className="text-[10px] text-[rgb(var(--text-muted))] font-mono">{domain}</span>
            <span className="text-[10px] text-[rgb(var(--text-muted))] ml-auto whitespace-nowrap">
              {formatDistanceToNow(new Date(finding.found_at), { addSuffix: true })}
            </span>
          </div>

          <p className="text-sm font-medium truncate">{finding.title || finding.source_url || domain}</p>

          {/* Snippet clipping — always visible */}
          {finding.snippet && (
            <p className="mt-1 text-xs text-[rgb(var(--text-secondary))] font-mono leading-relaxed line-clamp-2">
              {finding.snippet}
            </p>
          )}
        </div>
      </div>

      {/* Expanded — full snippet + sentiment corrector */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
            className="overflow-hidden border-t border-[rgb(var(--border))]">
            <div className="p-3 space-y-3">
              {/* Full snippet */}
              {finding.snippet && (
                <div className="rounded-lg bg-[rgb(var(--surface-2))] p-3">
                  <p className="text-[10px] uppercase font-semibold text-[rgb(var(--text-muted))] mb-1.5">Page clipping</p>
                  <p className="text-xs font-mono text-[rgb(var(--text-secondary))] whitespace-pre-wrap break-words leading-relaxed">
                    {finding.snippet}
                  </p>
                </div>
              )}

              {/* Source URL */}
              {finding.source_url && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-[rgb(var(--text-muted))]">Source:</span>
                  <a href={finding.source_url} target="_blank" rel="noopener noreferrer"
                    className="text-[11px] text-brand-500 hover:underline font-mono truncate flex items-center gap-1">
                    {finding.source_url}
                    <ExternalLink size={10} />
                  </a>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3 text-[10px] text-[rgb(var(--text-muted))]">
                  <span>Confidence: <span className="font-semibold text-[rgb(var(--text-primary))]">{Math.round(finding.match_confidence)}%</span></span>
                  <span>Risk score: <span className="font-semibold text-[rgb(var(--text-primary))]">{Math.round(finding.risk_score)}</span></span>
                </div>
                <SentimentCorrector finding={finding} onCorrected={setFinding} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Keyword Row ───────────────────────────────────────────────────────────────

function KeywordRow({ kw, onEdit, onDelete, onToggle }: {
  kw: any
  onEdit: () => void
  onDelete: () => void
  onToggle: () => void
}) {
  const [expanded, setExpanded]   = useState(false)
  const [findings, setFindings]   = useState<Finding[]>([])
  const [timeline, setTimeline]   = useState<any[]>([])
  const [loading, setLoading]     = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [f, t] = await Promise.all([
        findingsApi.list({ keyword_id: kw.id, limit: 50 }),
        findingsApi.timeline({ keyword_id: kw.id, days: 60 }),
      ])
      setFindings(f)
      setTimeline(t)
    } catch { toast.error('Failed to load findings') }
    finally { setLoading(false) }
  }

  useEffect(() => { if (expanded && findings.length === 0) load() }, [expanded])

  // Overall sentiment from timeline
  const avgSentiment = timeline.length
    ? timeline.filter((d) => d.avg_sentiment != null).reduce((s, d) => s + d.avg_sentiment, 0) /
      Math.max(1, timeline.filter((d) => d.avg_sentiment != null).length)
    : null

  const overallSentimentLabel: SentimentLabel =
    avgSentiment == null ? 'neutral' :
    avgSentiment >= 0.05 ? 'positive' :
    avgSentiment <= -0.05 ? 'negative' : 'neutral'

  const overallCfg = SENTIMENT_CFG[overallSentimentLabel]

  return (
    <div className="border-b border-[rgb(var(--border))] last:border-0">
      {/* Row header */}
      <div className="flex items-center gap-3 px-4 py-3 hover:bg-[rgb(var(--surface-2))] transition-colors">
        <button onClick={() => setExpanded((v) => !v)}
          className="text-[rgb(var(--text-muted))] shrink-0">
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>

        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setExpanded((v) => !v)}>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-medium">{kw.term}</span>
            <span className="badge badge-new text-[10px]">{kw.match_type}</span>
            {kw.category && <span className="text-[10px] text-[rgb(var(--text-muted))]">{kw.category}</span>}
          </div>
          <div className="flex items-center gap-3 mt-0.5">
            <span className="text-xs text-[rgb(var(--text-muted))]">
              <span className="font-semibold text-[rgb(var(--text-primary))]">{kw.hit_count}</span> hits
            </span>
            {kw.hit_count > 0 && avgSentiment != null && (
              <span className={clsx('badge text-[9px]', overallCfg.cls)}>
                Overall: {overallSentimentLabel} ({avgSentiment > 0 ? '+' : ''}{avgSentiment.toFixed(2)})
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Toggle checked={kw.is_active} onChange={onToggle} />
          <button onClick={onEdit}
            className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))] transition-colors">
            <Pencil size={13} />
          </button>
          <button onClick={onDelete}
            className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 transition-colors">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Expanded: timeline chart + findings */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[rgb(var(--border))] bg-[rgb(var(--surface-2))]">
            {loading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-10 w-full rounded-xl" />)}
              </div>
            ) : (
              <div className="p-4 space-y-4">
                {/* Detection timeline chart */}
                {timeline.length > 0 ? (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] uppercase font-semibold tracking-wide text-[rgb(var(--text-muted))]">
                        Detections over time
                      </p>
                      {avgSentiment != null && (
                        <span className={clsx('badge text-[10px]', overallCfg.cls)}>
                          Avg sentiment: {avgSentiment > 0 ? '+' : ''}{avgSentiment.toFixed(3)}
                        </span>
                      )}
                    </div>
                    <ResponsiveContainer width="100%" height={140}>
                      <ComposedChart data={timeline} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                        <XAxis dataKey="date"
                          tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false}
                          tickFormatter={(d) => { try { return format(parseISO(d), 'MMM d') } catch { return d } }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false} />
                        <YAxis yAxisId="right" orientation="right" domain={[-1, 1]}
                          tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false}
                          tickFormatter={(v) => v.toFixed(1)} />
                        <Tooltip
                          contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 11 }}
                          formatter={(v: any, name: string) => [
                            typeof v === 'number' ? (name === 'avg_sentiment' ? v.toFixed(3) : v) : v,
                            name === 'count' ? 'Detections' : 'Avg sentiment',
                          ]}
                          labelFormatter={(d) => { try { return format(parseISO(d), 'MMM d, yyyy') } catch { return d } }}
                        />
                        <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
                        <Bar yAxisId="left" dataKey="count" name="Detections"
                          fill="rgb(99 102 241 / 0.4)" radius={[2, 2, 0, 0]} />
                        <Line yAxisId="right" type="monotone" dataKey="avg_sentiment" name="Avg sentiment"
                          stroke={overallSentimentLabel === 'negative' ? '#ef4444' : overallSentimentLabel === 'positive' ? '#10b981' : '#94a3b8'}
                          strokeWidth={2} dot={false} connectNulls />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-[rgb(var(--text-muted))] text-center py-2">
                    No detections yet. Run a crawl with this keyword active.
                  </p>
                )}

                {/* Findings list */}
                {findings.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] uppercase font-semibold tracking-wide text-[rgb(var(--text-muted))]">
                        Detections ({findings.length})
                      </p>
                      <button onClick={load} className="btn-secondary !py-0.5 !px-2 text-[10px]">
                        <RefreshCw size={9} /> Reload
                      </button>
                    </div>
                    <div className="space-y-2">
                      {findings.map((f) => <FindingCard key={f.id} finding={f} />)}
                    </div>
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

// ── Overall Timeline Chart ────────────────────────────────────────────────────

function OverallTimeline() {
  const [data, setData]     = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    findingsApi.timeline({ days: 30 })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="skeleton h-32 w-full rounded-2xl" />
  if (data.length === 0) return null

  const avgAll = data.filter((d) => d.avg_sentiment != null)
  const overallAvg = avgAll.length
    ? avgAll.reduce((s, d) => s + d.avg_sentiment, 0) / avgAll.length
    : null

  const overallLabel: SentimentLabel =
    overallAvg == null ? 'neutral' :
    overallAvg >= 0.05 ? 'positive' :
    overallAvg <= -0.05 ? 'negative' : 'neutral'

  const sentColor = overallLabel === 'negative' ? '#ef4444' : overallLabel === 'positive' ? '#10b981' : '#94a3b8'

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-medium">All keyword detections — last 30 days</p>
        {overallAvg != null && (
          <span className={clsx('badge text-xs', SENTIMENT_CFG[overallLabel].cls)}>
            Overall sentiment: {overallLabel} ({overallAvg > 0 ? '+' : ''}{overallAvg.toFixed(3)})
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <ComposedChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
          <XAxis dataKey="date" tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false}
            tickFormatter={(d) => { try { return format(parseISO(d), 'MMM d') } catch { return d } }} />
          <YAxis yAxisId="left" tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false} />
          <YAxis yAxisId="right" orientation="right" domain={[-1, 1]}
            tick={{ fontSize: 9 }} stroke="rgb(var(--border))" tickLine={false}
            tickFormatter={(v) => v.toFixed(1)} />
          <Tooltip
            contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 8, fontSize: 11 }}
            formatter={(v: any, name: string) => [
              typeof v === 'number' ? (name === 'avg_sentiment' ? v.toFixed(3) : v) : v,
              name === 'count' ? 'Total detections' : 'Avg sentiment',
            ]}
            labelFormatter={(d) => { try { return format(parseISO(d), 'MMM d, yyyy') } catch { return d } }}
          />
          <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
          <Bar yAxisId="left" dataKey="count" name="Detections"
            fill="rgb(99 102 241 / 0.4)" radius={[2, 2, 0, 0]} />
          <Line yAxisId="right" type="monotone" dataKey="avg_sentiment" name="Avg sentiment"
            stroke={sentColor} strokeWidth={2} dot={false} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </Card>
  )
}

// ── Keywords Page ─────────────────────────────────────────────────────────────

export function Keywords() {
  const [keywords, setKeywords] = useState<any[]>([])
  const [loading, setLoading]   = useState(true)
  const [showAdd, setShowAdd]   = useState(false)
  const [editing, setEditing]   = useState<any>(null)

  const load = async () => {
    setLoading(true)
    try { setKeywords(await keywordsApi.list()) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const handleAdd = async (data: any) => {
    try {
      const kw = await keywordsApi.create(data)
      setKeywords((p) => [kw, ...p])
      setShowAdd(false)
      toast.success('Keyword added')
    } catch { toast.error('Failed to add keyword') }
  }

  const handleEdit = async (data: any) => {
    try {
      const kw = await keywordsApi.update(editing.id, data)
      setKeywords((p) => p.map((k) => (k.id === editing.id ? kw : k)))
      setEditing(null)
      toast.success('Keyword updated')
    } catch { toast.error('Failed to update') }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this keyword?')) return
    try {
      await keywordsApi.delete(id)
      setKeywords((p) => p.filter((k) => k.id !== id))
      toast.success('Deleted')
    } catch { toast.error('Failed to delete') }
  }

  const toggleActive = async (kw: any) => {
    try {
      const updated = await keywordsApi.update(kw.id, { is_active: !kw.is_active })
      setKeywords((p) => p.map((k) => (k.id === kw.id ? updated : k)))
    } catch { toast.error('Failed to update') }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Overall timeline */}
      <OverallTimeline />

      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {keywords.length} monitored term{keywords.length !== 1 ? 's' : ''}
        </p>
        <button onClick={() => setShowAdd(true)} className="btn-primary">
          <Plus size={14} /> Add Keyword
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-16 w-full rounded-2xl" />)}
        </div>
      ) : keywords.length === 0 ? (
        <EmptyState
          icon={<Tag size={28} />}
          title="No keywords yet"
          description="Add keywords, emails, domains, or regex patterns to monitor across OSINT sources."
          action={<button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={14} /> Add your first keyword</button>}
        />
      ) : (
        <div className="card overflow-hidden !p-0">
          {keywords.map((kw) => (
            <KeywordRow key={kw.id} kw={kw}
              onEdit={() => setEditing(kw)}
              onDelete={() => handleDelete(kw.id)}
              onToggle={() => toggleActive(kw)}
            />
          ))}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Keyword">
        <KeywordForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Keyword">
        {editing && <KeywordForm initial={editing} onSave={handleEdit} onCancel={() => setEditing(null)} />}
      </Modal>
    </div>
  )
}
