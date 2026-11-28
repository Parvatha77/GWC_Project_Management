import { useCallback, useEffect, useState } from 'react'
import { Cpu, Database, Mail, MessageSquare, RotateCw } from 'lucide-react'
import { api, errorInfo } from '../api/client'
import { usePoll } from '../hooks/usePoll'
import { fmtDateTime } from '../lib/format'
import { Badge, Button, Card, Empty, ErrorBox, Gauge, PageHeader, Skeleton, TH, useToast } from './ui/ui'

const STATUS = { extracted: ['green', 'Extracted'], pending: ['amber', 'Pending'], failed: ['red', 'Failed'] }

function Stat({ label, value, icon: Icon, color }) {
  return (
    <Card className="flex items-center gap-4">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${color}1a`, color }}><Icon className="h-5 w-5" /></div>
      <div><div className="text-sm text-slate-500">{label}</div><div className="text-2xl font-semibold tracking-tight">{value}</div></div>
    </Card>
  )
}

export default function Observability() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  const toast = useToast()
  const load = useCallback(() => api.observability().then(x => { setD(x); setErr(null) }).catch(e => setErr(errorInfo(e))), [])
  useEffect(() => { load() }, [load])
  usePoll(load, { interval: 10000, enabled: true })

  const retry = async id => {
    try { await api.retryItem(id); toast('Retrying LLM extraction...'); load() } catch { toast('Retry failed', 'error') }
  }
  if (err && !d) return <ErrorBox title="Unable to load observability data" message={err.message} onRetry={load} />
  if (!d) return <Card className="space-y-3"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-32 w-full" /></Card>
  const t = d.totals, q = d.quality
  const pct = v => (v == null ? 0 : v)
  const txt = v => (v == null ? 'no data' : `${v}%`)

  return (
    <div>
      <PageHeader title="AI Observability" subtitle="Ingestion log, LLM health and data quality" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total items" value={t.items} icon={Database} color="#2563eb" />
        <Stat label="Emails" value={t.emails} icon={Mail} color="#7c3aed" />
        <Stat label="Chat messages" value={t.chat_messages} icon={MessageSquare} color="#10b981" />
        <Stat label="LLM calls (7d)" value={`${t.llm_calls_week}${t.llm_failures_week ? ` · ${t.llm_failures_week} failed` : ''}`} icon={Cpu} color="#f59e0b" />
      </div>

      <Card className="mb-6">
        <div className="mb-4 font-semibold">Data quality</div>
        <Gauge label="Email extraction" pct={pct(q.email_extraction)} text={txt(q.email_extraction)} color="#10b981" />
        <Gauge label="Chat extraction" pct={pct(q.chat_extraction)} text={txt(q.chat_extraction)} color="#10b981" />
        <Gauge label="Project mapping" pct={pct(q.project_mapping)} text={txt(q.project_mapping)} color="#2563eb" />
        <p className="text-xs text-slate-400">Extraction = LLM calls that returned usable JSON. Mapping = project-suggestion calls that succeeded.</p>
      </Card>

      <Card className="p-0">
        <div className="border-b border-slate-100 px-5 py-4 font-semibold">Ingestion log</div>
        {d.log.length === 0 ? <div className="p-6"><Empty title="No ingested items yet" hint="Fetch and save emails or chats on the Projects page." /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="border-b border-slate-100">{['Timestamp', 'Type', 'Source', 'Project', 'LLM status', 'Actions'].map(h => <th key={h} className={TH}>{h}</th>)}</tr></thead>
              <tbody>
                {d.log.map(r => {
                  const [tone, label] = STATUS[r.llm_status] || ['gray', r.llm_status]
                  return (
                    <tr key={r.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">{fmtDateTime(r.timestamp)}</td>
                      <td className="px-4 py-3"><Badge tone={r.type === 'email' ? 'blue' : 'green'}>{r.type === 'email' ? 'EMAIL' : 'CHAT'}</Badge></td>
                      <td className="max-w-[240px] truncate px-4 py-3 text-sm" title={r.subject}>{r.source}</td>
                      <td className="px-4 py-3 text-sm">{r.project}</td>
                      <td className="px-4 py-3"><Badge tone={tone}>{label}</Badge>{r.llm_status === 'failed' && <div className="mt-0.5 text-xs text-red-500">LLM extraction failed - will retry</div>}</td>
                      <td className="px-4 py-3">{r.llm_status !== 'pending' && <Button size="sm" onClick={() => retry(r.id)}><RotateCw className="h-3 w-3" /> Retry</Button>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
