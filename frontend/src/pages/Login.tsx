import { useState } from 'react'
import { motion } from 'framer-motion'
import { Shield } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../lib/api'
import { useAuthStore } from '../lib/store'
import toast from 'react-hot-toast'

export function Login() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [mode, setMode]         = useState<'login' | 'register'>('login')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [name, setName]         = useState('')
  const [loading, setLoading]   = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (mode === 'register') {
        await authApi.register(email, password, name)
        toast.success('Account created — please log in')
        setMode('login')
      } else {
        const tokens = await authApi.login(email, password)
        // Store token first so the /me request has an Authorization header
        localStorage.setItem('access_token', tokens.access_token)
        const user = await authApi.me()
        setAuth(user, tokens.access_token)
        navigate('/')
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[rgb(var(--bg))] px-4">
      {/* Background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full
                        bg-brand-500/10 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="w-full max-w-sm"
      >
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 shadow-lg">
            <Shield size={22} className="text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight">WebReviewer</h1>
            <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
              OSINT Dark Web Monitor
            </p>
          </div>
        </div>

        <div className="card p-6">
          {/* Tab switcher */}
          <div className="mb-6 flex rounded-xl bg-[rgb(var(--surface-2))] p-1">
            {(['login', 'register'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setMode(tab)}
                className={`flex-1 rounded-lg py-1.5 text-sm font-medium transition-all duration-200 ${
                  mode === tab
                    ? 'bg-[rgb(var(--surface))] text-[rgb(var(--text-primary))] shadow-card'
                    : 'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))]'
                }`}
              >
                {tab === 'login' ? 'Sign In' : 'Register'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                  Full Name
                </label>
                <input
                  required
                  className="input"
                  placeholder="Jane Smith"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Email
              </label>
              <input
                required
                type="email"
                className="input"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Password
              </label>
              <input
                required
                type="password"
                className="input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5 mt-2">
              {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-[rgb(var(--text-muted))]">
          For authorized security monitoring use only.
        </p>
      </motion.div>
    </div>
  )
}
