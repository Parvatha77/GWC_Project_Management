import { useCallback, useEffect, useState } from 'react'
import { Activity, CheckSquare, FolderKanban, FolderOpen, Mail, MessageSquare } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, errorInfo } from '../api/client'
import { Card, Empty, ErrorBox, Gauge, PageHeader, Skeleton } from './ui/ui'

const COLORS = ['#2563eb', '#f97316', '#10b981', '#7c3aed', '#f59e0b']

function Kpi({ label, value, icon: Icon, color }) {
  return (
    <Card className="flex items-center gap-4">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${color}1a`, color }}><Icon className="h-5 w-5" /></div>
      <div><div className="text-sm text-slate-500">{label}</div><div className="text-2xl font-semibold tracking-tight">{value}</div></div>
    </Card>
  )
}

export default function Analytics() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  const load = useCallback(() => { setErr(null); api.analytics().then(setD).catch(e => setErr(errorInfo(e))) }, [])
  useEffect(load, [load])

  if (err) return <ErrorBox title="Unable to load analytics" message={err.message} onRetry={load} />
  if (!d) return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <Card key={i}><Skeleton className="h-3 w-2/3" /><Skeleton className="mt-3 h-7 w-1/2" /></Card>)}</div>
      <Card><Skeleton className="h-52 w-full" /></Card>
    </div>
  )
  const k = d.kpis
  const sentData = d.sentiment.weeks.map((w, i) => ({ week: w, ...Object.fromEntries(d.sentiment.series.map(s => [s.project, s.data[i]])) }))

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Activity, sentiment and deadlines across all projects" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Active projects" value={k.active_projects} icon={FolderKanban} color="#2563eb" />
        <Kpi label="Emails ingested" value={k.emails} icon={Mail} color="#7c3aed" />
        <Kpi label="Chat messages" value={k.chat_messages} icon={MessageSquare} color="#10b981" />
        <Kpi label="Action items" value={k.action_items} icon={CheckSquare} color="#f59e0b" />
      </div>
      {d.activity.length === 0 ? <Empty icon={FolderOpen} title="No data yet" hint="Create a project and fetch emails or chats on the Projects page." /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center gap-2 font-semibold"><Activity className="h-4 w-4 text-blue-600" /> Activity by source</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={d.activity}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="project" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip /><Legend />
                  <Bar isAnimationActive={false} dataKey="emails" name="Emails" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="chats" name="Chat messages" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="attachments" name="Attachments" fill="#7c3aed" radius={[4, 4, 0, 0]} /></BarChart>
              </ResponsiveContainer>
            </Card>
            <Card>
              <div className="mb-3 font-semibold">Client sentiment trend (weekly)</div>
              {sentData.length === 0 ? <p className="pt-20 text-center text-sm text-slate-500">Sentiment appears after LLM extraction.</p> : (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={sentData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="week" fontSize={12} /><YAxis domain={[0, 100]} fontSize={12} /><Tooltip /><Legend />
                    {d.sentiment.series.map((s, i) => <Line isAnimationActive={false} key={s.project} type="monotone" dataKey={s.project} stroke={COLORS[i % COLORS.length]} strokeWidth={2} connectNulls dot />)}
                  </LineChart>
                </ResponsiveContainer>
              )}
            </Card>
          </div>
          <Card>
            <div className="mb-4 font-semibold">Deadline health</div>
            {d.deadlines.length === 0 ? <p className="text-sm text-slate-500">Set a deadline on a project to track it here.</p> :
              d.deadlines.map(x => <Gauge key={x.project} label={x.project} pct={x.elapsed_pct}
                color={x.days_left < 0 ? '#ef4444' : x.elapsed_pct > 80 ? '#f59e0b' : '#2563eb'}
                text={x.days_left < 0 ? `${-x.days_left}d overdue` : `${x.days_left}d left`} />)}
            <p className="text-xs text-slate-400">Bar shows time elapsed since the project was created.</p>
          </Card>
        </>
      )}
    </div>
  )
}
