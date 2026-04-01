import { useState } from 'react'
import { motion } from 'framer-motion'
import { Search, ExternalLink } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { RiskBadge, StatusBadge } from '../components/ui/RiskBadge'
import { EmptyState } from '../components/ui/EmptyState'
import { findingsApi } from '../lib/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

export function Explorer() {
  const [query, setQuery]       = useState('')
  const [results, setResults]   = useState<any[] | null>(null)
  const [loading, setLoading]   = useState(false)

  const search = async () => {
    if (!query.trim()) return
    setLoading(true)
    try {
      // Pass source filter if query looks like a source name, otherwise general search
      const data = await findingsApi.list({ limit: 100 })
      // Client-side filter for demo; in production wire a proper search endpoint
      const q = query.toLowerCase()
      const filtered = data.filter(
        (f: any) =>
          f.title?.toLowerCase().includes(q) ||
          f.snippet?.toLowerCase().includes(q) ||
          f.source?.toLowerCase().includes(q) ||
          f.source_type?.toLowerCase().includes(q)
      )
      setResults(filtered)
    } catch {
      toast.error('Search failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Search bar */}
      <Card className="!p-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--text-muted))]" />
            <input
              className="input pl-9"
              placeholder="Search by keyword, source, title, or snippet…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search()}
            />
          </div>
          <button onClick={search} disabled={loading || !query.trim()} className="btn-primary">
            {loading ? 'Searching…' : 'Search'}
          </button>
        </div>
      </Card>

      {/* Results */}
      {results === null ? (
        <EmptyState
          icon={<Search size={28} />}
          title="Search your findings"
          description="Enter a keyword, domain, email, or source name to search across all collected data."
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Search size={28} />}
          title="No results"
          description={`No findings matched "${query}". Try a different search term.`}
        />
      ) : (
        <>
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {results.length} result{results.length !== 1 ? 's' : ''} for "{query}"
          </p>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[rgb(var(--border))] text-xs text-[rgb(var(--text-muted))]">
                  <th className="px-4 py-3 text-left font-medium">Title / Source</th>
                  <th className="px-4 py-3 text-left font-medium">Risk</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-left font-medium">Found</th>
                  <th className="px-4 py-3 text-left font-medium">Score</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {results.map((f) => (
                  <motion.tr
                    key={f.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b border-[rgb(var(--border))] last:border-0
                               hover:bg-[rgb(var(--surface-2))] transition-colors"
                  >
                    <td className="px-4 py-3 max-w-xs">
                      <p className="truncate font-medium">{f.title || f.source}</p>
                      {f.snippet && (
                        <p className="truncate text-xs text-[rgb(var(--text-muted))]">{f.snippet}</p>
                      )}
                    </td>
                    <td className="px-4 py-3"><RiskBadge level={f.risk_level} /></td>
                    <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                    <td className="px-4 py-3 text-xs text-[rgb(var(--text-muted))] whitespace-nowrap">
                      {format(new Date(f.found_at), 'MMM d, yyyy HH:mm')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 w-16 rounded-full bg-[rgb(var(--surface-2))]">
                          <div
                            className={`h-full rounded-full ${
                              f.risk_score >= 80 ? 'bg-red-500' :
                              f.risk_score >= 60 ? 'bg-orange-500' :
                              f.risk_score >= 35 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${f.risk_score}%` }}
                          />
                        </div>
                        <span className="text-xs">{f.risk_score}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {f.source_url && (
                        <a
                          href={f.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[rgb(var(--text-muted))] hover:text-brand-500 transition-colors"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
