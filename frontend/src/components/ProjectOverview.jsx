import { useMemo } from 'react'
import { AlertTriangle, CheckCircle2, Clock, Lightbulb, ListChecks, Mail, MessageSquare, RefreshCw, Smile, Sparkles, Target } from 'lucide-react'
import { ago } from '../lib/format'
import { Badge, Button, Card, Empty, ErrorBox, Skeleton, cx } from './ui/ui'

const SENT = { positive: 85, neutral: 60, negative: 30 }

function Stat({ label, value, sub, icon: Icon, color }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}1a`, color }}><Icon className="h-5 w-5" /></div>
      <div className="min-w-0">
        <div className="truncate text-xs text-slate-500">{label}</div>
        <div className="truncate text-xl font-semibold leading-tight tracking-tight">{value}</div>
        {sub && <div className="truncate text-xs text-slate-400">{sub}</div>}
      </div>
    </Card>
  )
}

function CardTitle({ icon: Icon, color = '#2563eb', children, right }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 font-semibold text-slate-900">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: `${color}1a`, color }}><Icon className="h-4 w-4" /></span>
        {children}
      </div>
      {right}
    </div>
  )
}

function Bullets({ items, tone = 'blue' }) {
  if (!items?.length) return <p className="text-sm text-slate-400">None recorded</p>
  const dot = tone === 'red' ? 'bg-red-500' : tone === 'green' ? 'bg-emerald-500' : 'bg-blue-500'
  return (
    <ul className="space-y-2 text-sm leading-relaxed text-slate-700">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2.5"><span className={cx('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', dot)} />
          <span>{typeof x === 'string' ? x : <><b className="font-medium text-slate-900">{x.owner || 'Unassigned'}</b> - {x.task}</>}</span></li>
      ))}
    </ul>
  )
}

function Block({ title, children }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
      <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
      {children}
    </div>
  )
}

export default function ProjectOverview({ project, items, summary, sumErr, busy, onRegenerate, sugg, suggBusy, onSuggest, done, onToggleTodo }) {
  const d = useMemo(() => {
    const todos = {}
    let total = 0
    items.forEach(it => (it.action_items || []).forEach((a, idx) => {
      const owner = a.owner || 'Unassigned'
      ;(todos[owner] ||= []).push({ key: `${it.id}:${idx}`, task: a.task }); total += 1
    }))
    const counts = { positive: 0, neutral: 0, negative: 0 }
    items.forEach(i => { if (counts[i.sentiment] !== undefined) counts[i.sentiment] += 1 })
    const scored = items.map(i => SENT[i.sentiment]).filter(Boolean)
    return {
      todos, total, counts,
      avg: scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null,
      blockers: [...new Set(items.flatMap(i => i.blockers || []))],
      last: items[0]?.timestamp,
    }
  }, [items])
  const doneCount = Object.values(d.todos).flat().filter(t => done[t.key]).length
  const sentLabel = d.avg === null ? '—' : d.avg > 66 ? 'Positive' : d.avg > 45 ? 'Neutral' : 'Negative'
  const sentColor = d.avg === null ? '#94a3b8' : d.avg > 66 ? '#10b981' : d.avg > 45 ? '#f59e0b' : '#ef4444'

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Emails" value={project.email_count} icon={Mail} color="#2563eb" />
        <Stat label="Chat messages" value={project.chat_count} icon={MessageSquare} color="#10b981" />
        <Stat label="To-dos" value={d.total ? `${doneCount}/${d.total}` : '0'} sub="completed" icon={ListChecks} color="#7c3aed" />
        <Stat label="Sentiment" value={sentLabel} icon={Smile} color={sentColor} />
        <Stat label="Blockers" value={d.blockers.length} icon={AlertTriangle} color={d.blockers.length ? '#ef4444' : '#10b981'} />
        <Stat label="Last activity" value={ago(d.last)} icon={Clock} color="#f59e0b" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        {/* ---- AI summary (2/3) ---- */}
        <Card className="xl:col-span-2">
          <CardTitle icon={Sparkles} color="#2563eb" right={
            <Button size="sm" onClick={onRegenerate} loading={busy} disabled={items.length === 0}><RefreshCw className="h-3.5 w-3.5" /> {summary ? 'Regenerate' : 'Generate summary'}</Button>}>
            AI summary {summary && <span className="text-sm font-normal text-slate-400">· {summary.summary_date}</span>}
          </CardTitle>
          {busy && <div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-2/3" /></div>}
          {!busy && sumErr && <ErrorBox title="LLM unavailable - summary not generated" message={sumErr.message} onRetry={onRegenerate} />}
          {!busy && !sumErr && !summary && <Empty icon={Sparkles} title="No summary yet" hint={items.length ? 'Click "Generate summary" to create one from this project\'s activity.' : 'Save some emails or chats to this project first.'} />}
          {!busy && summary && (
            <div className="space-y-4">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-[15px] leading-relaxed text-slate-800">{summary.overall_status}</div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Block title="Decisions"><Bullets items={summary.decisions} /></Block>
                <Block title="Action items"><Bullets items={summary.action_items} /></Block>
                <Block title="Next steps"><Bullets items={summary.next_steps} /></Block>
              </div>
              {summary.blockers?.length > 0 && (
                <div className="rounded-xl border border-red-100 bg-red-50/60 p-4">
                  <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-red-600"><AlertTriangle className="h-3.5 w-3.5" /> Blockers</div>
                  <Bullets items={summary.blockers} tone="red" />
                </div>
              )}
              {summary.sentiment_trend && <p className="text-xs text-slate-500">Sentiment trend: {summary.sentiment_trend}</p>}
            </div>
          )}
        </Card>

        {/* ---- right column ---- */}
        <div className="space-y-6">
          <Card>
            <CardTitle icon={Smile} color={sentColor}>Client sentiment</CardTitle>
            {d.avg === null ? <p className="text-sm text-slate-500">Appears once the LLM has analysed your items.</p> : (
              <>
                <div className="mb-3 flex items-end justify-between"><span className="text-2xl font-semibold" style={{ color: sentColor }}>{sentLabel}</span><span className="text-sm text-slate-400">{d.avg}/100</span></div>
                <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${d.avg}%`, background: sentColor }} /></div>
                <div className="flex gap-2">
                  <Badge tone="green">{d.counts.positive} positive</Badge><Badge tone="gray">{d.counts.neutral} neutral</Badge><Badge tone="red">{d.counts.negative} negative</Badge>
                </div>
              </>
            )}
          </Card>

          <Card>
            <CardTitle icon={AlertTriangle} color={d.blockers.length ? '#ef4444' : '#10b981'}>Blockers & risks</CardTitle>
            {d.blockers.length === 0
              ? <div className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> No blockers recorded</div>
              : <Bullets items={d.blockers} tone="red" />}
          </Card>

          <Card>
            <CardTitle icon={ListChecks} color="#7c3aed" right={d.total > 0 && <span className="text-xs text-slate-400">{doneCount} of {d.total} done</span>}>To-do</CardTitle>
            {d.total === 0 ? <p className="text-sm text-slate-500">Action items appear here once the LLM extracts them.</p> : (
              <>
                <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${(doneCount / d.total) * 100}%` }} /></div>
                {Object.entries(d.todos).map(([owner, list]) => (
                  <div key={owner} className="mb-3 last:mb-0">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{owner}</div>
                    {list.map(t => (
                      <label key={t.key} className="flex cursor-pointer items-start gap-2.5 py-1 text-sm">
                        <input type="checkbox" className="mt-0.5 accent-violet-600" checked={!!done[t.key]} onChange={() => onToggleTodo(t.key)} />
                        <span className={cx('leading-snug', done[t.key] && 'text-slate-400 line-through')}>{t.task}</span>
                      </label>
                    ))}
                  </div>
                ))}
              </>
            )}
          </Card>
        </div>
      </div>

      {/* ---- client suggestions (full width) ---- */}
      <Card>
        <CardTitle icon={Lightbulb} color="#f59e0b" right={
          <Button size="sm" onClick={onSuggest} loading={suggBusy} disabled={items.length === 0}>{Array.isArray(sugg) ? 'Regenerate' : 'Generate'}</Button>}>
          How to impress the client
        </CardTitle>
        {!sugg && !suggBusy && <p className="text-sm text-slate-500">AI-generated ideas for the next client meeting, based on this project's recent activity.</p>}
        {suggBusy && <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-20 w-full" />)}</div>}
        {sugg?.error && <ErrorBox title="LLM unavailable" message={sugg.error.message} onRetry={onSuggest} />}
        {Array.isArray(sugg) && !suggBusy && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sugg.map((s, i) => (
              <div key={i} className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-sm font-semibold text-amber-700">{i + 1}</div>
                <div><div className="text-sm font-semibold text-slate-900">{s.title}</div><div className="mt-1 text-sm leading-relaxed text-slate-600">{s.detail}</div></div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
