import { useState } from 'react'
import { Card } from '../components/ui/Card'
import { Toggle } from '../components/ui/Toggle'
import { useUIStore, useAuthStore } from '../lib/store'
import toast from 'react-hot-toast'
import { Bell, Webhook, Mail, Moon, Shield } from 'lucide-react'

export function Settings() {
  const { theme, setTheme } = useUIStore()
  const { user } = useAuthStore()

  const [email, setEmail]     = useState({ enabled: true, address: user?.email ?? '' })
  const [slack, setSlack]     = useState({ enabled: false, channel: '#security-alerts', token: '' })
  const [webhook, setWebhook] = useState({ enabled: false, url: '' })
  const [saving, setSaving]   = useState(false)

  const save = async () => {
    setSaving(true)
    await new Promise((r) => setTimeout(r, 600))
    setSaving(false)
    toast.success('Settings saved')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-in">
      {/* Appearance */}
      <Card>
        <div className="flex items-center gap-2 mb-5">
          <Moon size={16} className="text-[rgb(var(--text-muted))]" />
          <h2 className="text-sm font-semibold">Appearance</h2>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm">Dark Mode</p>
            <p className="text-xs text-[rgb(var(--text-muted))]">
              Toggle between light and dark interface
            </p>
          </div>
          <Toggle checked={theme === 'dark'} onChange={(v) => setTheme(v ? 'dark' : 'light')} />
        </div>
      </Card>

      {/* Email alerts */}
      <Card>
        <div className="flex items-center gap-2 mb-5">
          <Mail size={16} className="text-[rgb(var(--text-muted))]" />
          <h2 className="text-sm font-semibold">Email Alerts</h2>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm">Enable email notifications</p>
            <Toggle checked={email.enabled} onChange={(v) => setEmail((p) => ({ ...p, enabled: v }))} />
          </div>
          {email.enabled && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Recipient Email
              </label>
              <input
                className="input"
                type="email"
                value={email.address}
                onChange={(e) => setEmail((p) => ({ ...p, address: e.target.value }))}
              />
            </div>
          )}
        </div>
      </Card>

      {/* Slack */}
      <Card>
        <div className="flex items-center gap-2 mb-5">
          <Bell size={16} className="text-[rgb(var(--text-muted))]" />
          <h2 className="text-sm font-semibold">Slack Integration</h2>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm">Enable Slack alerts</p>
            <Toggle checked={slack.enabled} onChange={(v) => setSlack((p) => ({ ...p, enabled: v }))} />
          </div>
          {slack.enabled && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                  Bot Token
                </label>
                <input
                  className="input font-mono"
                  type="password"
                  placeholder="xoxb-…"
                  value={slack.token}
                  onChange={(e) => setSlack((p) => ({ ...p, token: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                  Channel
                </label>
                <input
                  className="input font-mono"
                  value={slack.channel}
                  onChange={(e) => setSlack((p) => ({ ...p, channel: e.target.value }))}
                />
              </div>
            </>
          )}
        </div>
      </Card>

      {/* Webhook */}
      <Card>
        <div className="flex items-center gap-2 mb-5">
          <Webhook size={16} className="text-[rgb(var(--text-muted))]" />
          <h2 className="text-sm font-semibold">Webhook</h2>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm">Enable webhook</p>
            <Toggle checked={webhook.enabled} onChange={(v) => setWebhook((p) => ({ ...p, enabled: v }))} />
          </div>
          {webhook.enabled && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Endpoint URL
              </label>
              <input
                className="input font-mono"
                type="url"
                placeholder="https://your-service.com/hook"
                value={webhook.url}
                onChange={(e) => setWebhook((p) => ({ ...p, url: e.target.value }))}
              />
              <p className="mt-1 text-xs text-[rgb(var(--text-muted))]">
                POST request with JSON finding payload on each new alert.
              </p>
            </div>
          )}
        </div>
      </Card>

      {/* Compliance */}
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Shield size={16} className="text-[rgb(var(--text-muted))]" />
          <h2 className="text-sm font-semibold">Compliance & Data Sources</h2>
        </div>
        <p className="text-xs text-[rgb(var(--text-secondary))] leading-relaxed">
          WebReviewer uses only lawful, publicly accessible or licensed data sources including
          HaveIBeenPwned (HIBP), IntelX, Shodan, and VirusTotal. No unlawful data collection is
          performed. All data is processed for defensive monitoring purposes only.
        </p>
      </Card>

      <button onClick={save} disabled={saving} className="btn-primary w-full justify-center py-3">
        {saving ? 'Saving…' : 'Save Settings'}
      </button>
    </div>
  )
}
