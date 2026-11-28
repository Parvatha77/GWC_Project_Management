import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Folder, Mail, MessageSquare, Search } from 'lucide-react'
import { api } from '../api/client'
import { Spinner } from './ui/ui'

export default function GlobalSearch() {
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const nav = useNavigate()

  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return undefined }
    setBusy(true)
    const t = setTimeout(() => api.search(q.trim()).then(setRes).catch(() => setRes(null)).finally(() => setBusy(false)), 250)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const h = e => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const go = (projectId, tab) => { setOpen(false); setQ(''); nav(`/projects?open=${projectId}${tab ? `&tab=${tab}` : ''}`) }
  const empty = res && !res.projects.length && !res.items.length

  return (
    <div ref={box} className="relative w-full max-w-xl">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={q} onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
        placeholder="Search projects, emails, chats..."
        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm shadow-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
      {busy && <Spinner className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />}
      {open && res && (
        <div className="absolute z-30 mt-2 max-h-96 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {empty && <div className="px-3 py-4 text-sm text-slate-500">No matches for "{q}"</div>}
          {res.projects.map(p => (
            <button key={p.id} onClick={() => go(p.id)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50">
              <Folder className="h-4 w-4 text-blue-600" />
              <div className="min-w-0"><div className="truncate text-sm font-medium">{p.name}</div><div className="truncate text-xs text-slate-500">{p.client_name || 'Project'}</div></div>
            </button>
          ))}
          {res.items.map(i => (
            <button key={i.id} onClick={() => go(i.project_id, 'Activity')} className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50">
              {i.type === 'email' ? <Mail className="mt-0.5 h-4 w-4 text-blue-600" /> : <MessageSquare className="mt-0.5 h-4 w-4 text-emerald-600" />}
              <div className="min-w-0"><div className="truncate text-sm font-medium">{i.title}</div>
                <div className="truncate text-xs text-slate-500">{i.project} · {i.preview}</div></div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
