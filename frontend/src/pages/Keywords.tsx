import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Tag, Pencil, Trash2, Search } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { Toggle } from '../components/ui/Toggle'
import { EmptyState } from '../components/ui/EmptyState'
import { keywordsApi } from '../lib/api'
import toast from 'react-hot-toast'

const MATCH_TYPES = ['exact', 'regex', 'fuzzy']
const CATEGORIES  = ['credential', 'pii', 'financial', 'brand', 'domain', 'other']

function KeywordForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: any
  onSave: (data: any) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState({
    term: initial?.term ?? '',
    match_type: initial?.match_type ?? 'fuzzy',
    fuzzy_threshold: initial?.fuzzy_threshold ?? 80,
    category: initial?.category ?? 'other',
    is_active: initial?.is_active ?? true,
    alert_on_match: initial?.alert_on_match ?? true,
  })

  const set = (k: string, v: any) => setForm((p) => ({ ...p, [k]: v }))

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
          Keyword / Pattern
        </label>
        <input
          className="input"
          placeholder="e.g. acme-corp, ^admin@.*\.com$"
          value={form.term}
          onChange={(e) => set('term', e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Match Type
          </label>
          <select
            className="input"
            value={form.match_type}
            onChange={(e) => set('match_type', e.target.value)}
          >
            {MATCH_TYPES.map((t) => (
              <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Category
          </label>
          <select
            className="input"
            value={form.category}
            onChange={(e) => set('category', e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
            ))}
          </select>
        </div>
      </div>

      {form.match_type === 'fuzzy' && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
            Fuzzy Threshold: {form.fuzzy_threshold}%
          </label>
          <input
            type="range" min={50} max={100} step={5}
            value={form.fuzzy_threshold}
            onChange={(e) => set('fuzzy_threshold', Number(e.target.value))}
            className="w-full accent-brand-500"
          />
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

export function Keywords() {
  const [keywords, setKeywords] = useState<any[]>([])
  const [loading, setLoading]   = useState(true)
  const [showAdd, setShowAdd]   = useState(false)
  const [editing, setEditing]   = useState<any>(null)

  const load = async () => {
    setLoading(true)
    try {
      setKeywords(await keywordsApi.list())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleAdd = async (data: any) => {
    try {
      const kw = await keywordsApi.create(data)
      setKeywords((p) => [kw, ...p])
      setShowAdd(false)
      toast.success('Keyword added')
    } catch {
      toast.error('Failed to add keyword')
    }
  }

  const handleEdit = async (data: any) => {
    try {
      const kw = await keywordsApi.update(editing.id, data)
      setKeywords((p) => p.map((k) => (k.id === editing.id ? kw : k)))
      setEditing(null)
      toast.success('Keyword updated')
    } catch {
      toast.error('Failed to update')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this keyword?')) return
    try {
      await keywordsApi.delete(id)
      setKeywords((p) => p.filter((k) => k.id !== id))
      toast.success('Deleted')
    } catch {
      toast.error('Failed to delete')
    }
  }

  const toggleActive = async (kw: any) => {
    try {
      const updated = await keywordsApi.update(kw.id, { is_active: !kw.is_active })
      setKeywords((p) => p.map((k) => (k.id === kw.id ? updated : k)))
    } catch {
      toast.error('Failed to update')
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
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
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : keywords.length === 0 ? (
        <EmptyState
          icon={<Tag size={28} />}
          title="No keywords yet"
          description="Add keywords, emails, domains, or regex patterns to monitor across OSINT sources."
          action={
            <button onClick={() => setShowAdd(true)} className="btn-primary">
              <Plus size={14} /> Add your first keyword
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgb(var(--border))] text-xs text-[rgb(var(--text-muted))]">
                <th className="px-4 py-3 text-left font-medium">Term</th>
                <th className="px-4 py-3 text-left font-medium">Type</th>
                <th className="px-4 py-3 text-left font-medium">Category</th>
                <th className="px-4 py-3 text-left font-medium">Hits</th>
                <th className="px-4 py-3 text-left font-medium">Active</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {keywords.map((kw) => (
                  <motion.tr
                    key={kw.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="border-b border-[rgb(var(--border))] last:border-0
                               hover:bg-[rgb(var(--surface-2))] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm">{kw.term}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge badge-new">{kw.match_type}</span>
                    </td>
                    <td className="px-4 py-3 text-[rgb(var(--text-secondary))]">
                      {kw.category || '—'}
                    </td>
                    <td className="px-4 py-3 font-medium">{kw.hit_count}</td>
                    <td className="px-4 py-3">
                      <Toggle checked={kw.is_active} onChange={() => toggleActive(kw)} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setEditing(kw)}
                          className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] transition-colors
                                     hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--text-primary))]"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleDelete(kw.id)}
                          className="rounded-lg p-1.5 text-[rgb(var(--text-muted))] transition-colors
                                     hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      {/* Add modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Keyword">
        <KeywordForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
      </Modal>

      {/* Edit modal */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Keyword">
        {editing && (
          <KeywordForm initial={editing} onSave={handleEdit} onCancel={() => setEditing(null)} />
        )}
      </Modal>
    </div>
  )
}
