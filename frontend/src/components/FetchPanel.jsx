import { useState } from 'react'
import { Mail, MessageSquare, Paperclip, X } from 'lucide-react'
import { api, errorInfo } from '../api/client'
import { useIngest } from '../hooks/useIngest'
import { Badge, Button, Empty, ErrorBox, Skeleton, Spinner, useToast } from './ui/ui'
import SuggestProject from './SuggestProject'

const fmt = ts => new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

export default function FetchPanel({ kind, projects, onClose, onSaved }) {
  const toast = useToast()
  const ing = useIngest(kind, projects)
  const [saving, setSaving] = useState(false)
  const count = Object.values(ing.selected).filter(Boolean).length
  const waiting = Object.values(ing.suggestions).some(s => s === 'loading')

  const save = async () => {
    setSaving(true)
    try {
      const created = {}                                  // new project name -> id (create once)
      const touched = new Set()
      let saved = 0, dup = 0
      for (const it of ing.items.filter(i => ing.selected[i.key])) {
        const c = ing.choices[it.key]
        if (!c) continue
        let pid = c.projectId
        if (c.mode === 'new') {
          const name = (c.name || '').trim()
          if (!name) throw new Error('Enter a name for each new project')
          const k = name.toLowerCase()
          if (!created[k]) created[k] = (await api.createProject({ name, client_name: '', keywords: [], pm_email: '' })).id
          pid = created[k]
        }
        const r = await api.saveItem({
          project_id: pid, type: it.type, source_id: it.key, sender: it.from, subject: it.title,
          content_text: it.text, timestamp: it.ts, raw_json: { attachments: it.attachments },
        })
        r.duplicate ? dup++ : saved++
        touched.add(pid)
      }
      toast(`${saved} item${saved === 1 ? '' : 's'} saved${dup ? ` (${dup} duplicate skipped)` : ''} · LLM extraction running...`)
      onSaved([...touched])
      onClose()
    } catch (e) {
      toast(e.message || errorInfo(e).message || 'Save failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  const Icon = kind === 'email' ? Mail : MessageSquare
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside className="slide-in flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
        <header className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <Icon className="h-5 w-5 text-blue-600" />
          <h2 className="flex-1 text-base font-semibold">{kind === 'email' ? 'Fetched emails' : 'Fetched chat messages'}</h2>
          <button onClick={onClose} aria-label="Close"><X className="h-5 w-5 text-slate-500" /></button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {ing.phase === 'fetching' && (
            <div>
              <div className="mb-4 flex items-center gap-2 text-sm text-slate-600"><Spinner /> Fetching from Microsoft 365...</div>
              {[0, 1, 2].map(i => <div key={i} className="mb-3 space-y-2 rounded-xl border border-slate-200 p-3"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-full" /></div>)}
            </div>
          )}
          {ing.phase === 'error' && (
            <ErrorBox title="Unable to connect to Microsoft 365. Check credentials in .env"
              message={ing.error?.message} onRetry={ing.retry} />
          )}
          {ing.phase === 'ready' && ing.items.length === 0 && (
            <Empty icon={Icon} title={`No new ${kind === 'email' ? 'emails' : 'chat messages'} found`}
              hint="Everything has already been saved, or nothing matched.">
              <Button onClick={ing.retry}>Fetch again</Button>
            </Empty>
          )}
          {ing.phase === 'ready' && ing.items.length > 0 && (
            <>
              <div className="mb-3 flex items-center gap-3 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-blue-600"
                  checked={count === ing.items.length} onChange={e => ing.toggleAll(e.target.checked)} /> Select all</label>
                <span className="text-slate-500">{count} of {ing.items.length} selected</span>
              </div>
              <ul className="space-y-3">
                {ing.items.map(it => (
                  <li key={it.key} className="rounded-xl border border-slate-200 p-3">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input type="checkbox" className="mt-1 accent-blue-600" checked={!!ing.selected[it.key]} onChange={() => ing.toggle(it.key)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium">{it.title}</span>
                          {it.attachments.length > 0 && <Badge tone="gray"><Paperclip className="h-3 w-3" />{it.attachments.length}</Badge>}
                        </div>
                        <div className="text-xs text-slate-500">{it.from} · {fmt(it.ts)}</div>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{it.preview}</p>
                      </div>
                    </label>
                    {ing.selected[it.key] && (
                      <SuggestProject suggestion={ing.suggestions[it.key]} projects={projects}
                        choice={ing.choices[it.key]} onChange={c => ing.setChoice(it.key, c)} />
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {ing.phase === 'ready' && ing.items.length > 0 && (
          <footer className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
            <span className="text-xs text-slate-500">{waiting ? 'Suggesting projects...' : 'Review assignments, then save.'}</span>
            <Button variant="primary" onClick={save} loading={saving} disabled={count === 0 || waiting}>
              Save selected ({count})
            </Button>
          </footer>
        )}
      </aside>
    </div>
  )
}
