import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, KeyRound, Globe, Pencil, Trash2, Eye, EyeOff, Copy } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { assetsApi } from '../lib/api'
import toast from 'react-hot-toast'
import { clsx } from 'clsx'

type AssetType = 'credential' | 'domain'

interface Asset {
  id: string
  asset_type: AssetType
  label: string
  site_url?: string
  username?: string
  has_password: boolean
  domain?: string
  notes?: string
  created_at: string
}

function AssetForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Asset
  onSave: (data: any) => void
  onCancel: () => void
}) {
  const [type, setType]       = useState<AssetType>(initial?.asset_type ?? 'credential')
  const [label, setLabel]     = useState(initial?.label ?? '')
  const [siteUrl, setSiteUrl] = useState(initial?.site_url ?? '')
  const [username, setUsername] = useState(initial?.username ?? '')
  const [password, setPassword] = useState('')
  const [domain, setDomain]   = useState(initial?.domain ?? '')
  const [notes, setNotes]     = useState(initial?.notes ?? '')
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
      {/* Type selector */}
      {!initial && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Type</label>
          <div className="flex rounded-xl bg-[rgb(var(--surface-2))] p-1 gap-1">
            {(['credential', 'domain'] as AssetType[]).map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={clsx(
                  'flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-medium transition-all',
                  type === t
                    ? 'bg-[rgb(var(--surface))] text-[rgb(var(--text-primary))] shadow-card'
                    : 'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))]'
                )}
              >
                {t === 'credential' ? <KeyRound size={13} /> : <Globe size={13} />}
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Label */}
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
                Password {initial?.has_password && <span className="text-[rgb(var(--text-muted))]">(leave blank to keep)</span>}
              </label>
              <div className="relative">
                <input
                  className="input pr-9"
                  type={showPass ? 'text' : 'password'}
                  placeholder={initial?.has_password ? '••••••••' : 'Enter password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]">
                  {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Domain */}
      <div>
        <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
          {type === 'domain' ? 'Domain Name' : 'Domain (optional)'}
        </label>
        <input className="input font-mono" placeholder="company.com"
          value={domain} onChange={(e) => setDomain(e.target.value)} />
      </div>

      {/* Notes */}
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
    try {
      const data = await assetsApi.reveal(asset.id)
      setRevealed(data.password ?? '')
    } catch {
      toast.error('Failed to reveal password')
    } finally {
      setLoading(false)
    }
  }

  const copy = async () => {
    if (!revealed) return
    await navigator.clipboard.writeText(revealed)
    toast.success('Copied to clipboard')
  }

  if (!asset.has_password) return <span className="text-[rgb(var(--text-muted))] text-xs">—</span>

  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-xs">
        {revealed !== null ? revealed : '••••••••'}
      </span>
      <button onClick={reveal} disabled={loading}
        className="rounded p-0.5 text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))] transition-colors">
        {revealed !== null ? <EyeOff size={12} /> : <Eye size={12} />}
      </button>
      {revealed !== null && (
        <button onClick={copy}
          className="rounded p-0.5 text-[rgb(var(--text-muted))] hover:text-brand-500 transition-colors">
          <Copy size={12} />
        </button>
      )}
    </div>
  )
}

export function Credentials() {
  const [assets, setAssets]     = useState<Asset[]>([])
  const [loading, setLoading]   = useState(true)
  const [showAdd, setShowAdd]   = useState(false)
  const [editing, setEditing]   = useState<Asset | null>(null)
  const [typeFilter, setTypeFilter] = useState<'all' | AssetType>('all')

  const load = async () => {
    setLoading(true)
    try {
      const params = typeFilter !== 'all' ? { asset_type: typeFilter } : {}
      setAssets(await assetsApi.list(params))
    } catch {
      toast.error('Failed to load assets')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [typeFilter])

  const handleAdd = async (data: any) => {
    try {
      const a = await assetsApi.create(data)
      setAssets((p) => [a, ...p])
      setShowAdd(false)
      toast.success('Asset added')
    } catch {
      toast.error('Failed to add asset')
    }
  }

  const handleEdit = async (data: any) => {
    if (!editing) return
    try {
      const a = await assetsApi.update(editing.id, data)
      setAssets((p) => p.map((x) => (x.id === editing.id ? a : x)))
      setEditing(null)
      toast.success('Asset updated')
    } catch {
      toast.error('Failed to update')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this asset?')) return
    try {
      await assetsApi.delete(id)
      setAssets((p) => p.filter((x) => x.id !== id))
      toast.success('Deleted')
    } catch {
      toast.error('Failed to delete')
    }
  }

  const credentials = assets.filter((a) => a.asset_type === 'credential')
  const domains     = assets.filter((a) => a.asset_type === 'domain')

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 rounded-xl bg-[rgb(var(--surface-2))] p-1">
          {(['all', 'credential', 'domain'] as const).map((f) => (
            <button key={f} onClick={() => setTypeFilter(f)}
              className={clsx(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                typeFilter === f
                  ? 'bg-[rgb(var(--surface))] text-[rgb(var(--text-primary))] shadow-card'
                  : 'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))]'
              )}>
              {f === 'all' ? 'All' : f === 'credential' ? '🔑 Credentials' : '🌐 Domains'}
            </button>
          ))}
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary">
          <Plus size={14} /> Add Asset
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-14 w-full rounded-2xl" />)}
        </div>
      ) : assets.length === 0 ? (
        <EmptyState
          icon={<KeyRound size={28} />}
          title="No assets yet"
          description="Add credentials (site + username + password) or domain names to monitor for exposure in data breaches."
          action={<button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={14} /> Add your first asset</button>}
        />
      ) : (
        <>
          {/* Credentials table */}
          {(typeFilter === 'all' || typeFilter === 'credential') && credentials.length > 0 && (
            <Card className="overflow-hidden !p-0">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-[rgb(var(--border))]">
                <KeyRound size={14} className="text-[rgb(var(--text-muted))]" />
                <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
                  Credentials
                </p>
                <span className="badge badge-new ml-auto">{credentials.length}</span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[rgb(var(--border))] text-xs text-[rgb(var(--text-muted))]">
                    <th className="px-4 py-2.5 text-left font-medium">Label</th>
                    <th className="px-4 py-2.5 text-left font-medium">Site</th>
                    <th className="px-4 py-2.5 text-left font-medium">Username</th>
                    <th className="px-4 py-2.5 text-left font-medium">Password</th>
                    <th className="px-4 py-2.5 text-left font-medium">Domain</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence>
                    {credentials.map((a) => (
                      <motion.tr key={a.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="border-b border-[rgb(var(--border))] last:border-0 hover:bg-[rgb(var(--surface-2))] transition-colors">
                        <td className="px-4 py-3 font-medium">{a.label}</td>
                        <td className="px-4 py-3 max-w-[180px]">
                          {a.site_url
                            ? <a href={a.site_url} target="_blank" rel="noopener noreferrer"
                                className="truncate block text-xs text-brand-500 hover:underline font-mono">{a.site_url}</a>
                            : <span className="text-[rgb(var(--text-muted))] text-xs">—</span>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{a.username ?? '—'}</td>
                        <td className="px-4 py-3"><PasswordCell asset={a} /></td>
                        <td className="px-4 py-3 font-mono text-xs text-[rgb(var(--text-secondary))]">{a.domain ?? '—'}</td>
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
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </Card>
          )}

          {/* Domains table */}
          {(typeFilter === 'all' || typeFilter === 'domain') && domains.length > 0 && (
            <Card className="overflow-hidden !p-0">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-[rgb(var(--border))]">
                <Globe size={14} className="text-[rgb(var(--text-muted))]" />
                <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
                  Domains
                </p>
                <span className="badge badge-new ml-auto">{domains.length}</span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[rgb(var(--border))] text-xs text-[rgb(var(--text-muted))]">
                    <th className="px-4 py-2.5 text-left font-medium">Label</th>
                    <th className="px-4 py-2.5 text-left font-medium">Domain</th>
                    <th className="px-4 py-2.5 text-left font-medium">Notes</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence>
                    {domains.map((a) => (
                      <motion.tr key={a.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="border-b border-[rgb(var(--border))] last:border-0 hover:bg-[rgb(var(--surface-2))] transition-colors">
                        <td className="px-4 py-3 font-medium">{a.label}</td>
                        <td className="px-4 py-3 font-mono text-sm text-brand-500">{a.domain ?? '—'}</td>
                        <td className="px-4 py-3 text-xs text-[rgb(var(--text-secondary))] max-w-xs truncate">{a.notes ?? '—'}</td>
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
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Asset" size="md">
        <AssetForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Asset" size="md">
        {editing && <AssetForm initial={editing} onSave={handleEdit} onCancel={() => setEditing(null)} />}
      </Modal>
    </div>
  )
}
