import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, BarChart, Bar,
} from 'recharts'
import { useUIStore } from '../../lib/store'

interface TrendPoint { date: string; count: number }

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const { theme } = useUIStore()
  const grid = theme === 'dark' ? '#1e1e3a' : '#f1f5f9'
  const text = theme === 'dark' ? '#64748b' : '#94a3b8'

  const formatted = data.map((d) => ({
    ...d,
    label: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  }))

  return (
    <ResponsiveContainer width="100%" height={160}>
      <AreaChart data={formatted} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="#6366f1" stopOpacity={0.25} />
            <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={grid} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: text }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: text }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            background: theme === 'dark' ? '#111120' : '#fff',
            border: `1px solid ${grid}`,
            borderRadius: '10px',
            fontSize: '12px',
            color: theme === 'dark' ? '#f1f5f9' : '#0f172a',
          }}
          cursor={{ stroke: '#6366f1', strokeWidth: 1, strokeDasharray: '4 4' }}
        />
        <Area
          type="monotone"
          dataKey="count"
          stroke="#6366f1"
          strokeWidth={2}
          fill="url(#trendGrad)"
          dot={false}
          activeDot={{ r: 4, fill: '#6366f1' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

interface DistItem { name: string; value: number; color: string }

export function RiskBarChart({ data }: { data: DistItem[] }) {
  const { theme } = useUIStore()
  const text = theme === 'dark' ? '#64748b' : '#94a3b8'

  return (
    <ResponsiveContainer width="100%" height={140}>
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barSize={28}>
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: text }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: text }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            background: theme === 'dark' ? '#111120' : '#fff',
            border: `1px solid ${theme === 'dark' ? '#1e1e3a' : '#f1f5f9'}`,
            borderRadius: '10px',
            fontSize: '12px',
          }}
          cursor={{ fill: theme === 'dark' ? '#1e1e3a' : '#f8fafc' }}
        />
        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
          {data.map((entry, i) => (
            <rect key={i} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
