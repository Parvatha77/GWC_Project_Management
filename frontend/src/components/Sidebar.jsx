import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { BarChart3, Eye, FolderKanban, Settings, Sparkles } from 'lucide-react'
import { api } from '../api/client'
import { cx } from './ui/ui'

const SECTIONS = [
  { label: 'Operate', items: [
    { to: '/', label: 'Analytics', icon: BarChart3, end: true },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
  ] },
  { label: 'Insight', items: [{ to: '/observability', label: 'AI Observability', icon: Eye }] },
]

export default function Sidebar() {
  const [open, setOpen] = useState(false)
  const [health, setHealth] = useState(null)
  useEffect(() => { if (open) api.health().then(setHealth).catch(() => setHealth({ ok: false })) }, [open])

  const row = (ok, label) => (
    <div className="flex items-center gap-2 text-xs text-slate-300"><span className={cx('h-2 w-2 rounded-full', ok ? 'bg-emerald-400' : 'bg-red-400')} />{label}</div>
  )
  return (
    <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col bg-[#0b1220] text-slate-300">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"><Sparkles className="h-5 w-5 text-white" /></div>
        <div>
          <div className="text-[15px] font-semibold leading-tight text-white">Project Intelligence</div>
          <div className="text-xs text-slate-400">Context console</div>
        </div>
      </div>
      <nav className="flex-1 px-3">
        {SECTIONS.map(s => (
          <div key={s.label} className="mb-6">
            <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">{s.label}</div>
            <div className="space-y-1">
              {s.items.map(n => (
                <NavLink key={n.to} to={n.to} end={n.end}
                  className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors',
                    isActive ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/30' : 'text-slate-300 hover:bg-white/5 hover:text-white')}>
                  <n.icon className="h-[18px] w-[18px]" /> {n.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="relative border-t border-white/10 p-4">
        {open && (
          <div className="absolute bottom-20 left-4 right-4 space-y-2 rounded-xl border border-white/10 bg-[#111a2e] p-3 shadow-xl">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Connections</div>
            {!health ? <div className="text-xs text-slate-400">Checking...</div> : health.ok === false ? row(false, 'Backend unreachable') : (
              <>{row(true, 'Backend')}{row(health.graph_configured, 'Microsoft Graph')}{row(health.llm_configured, 'Domo LLM')}
                <div className="pt-1 text-xs text-slate-500">Mailbox: {health.bot_email}</div></>
            )}
          </div>
        )}
        <button onClick={() => setOpen(o => !o)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-white/5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-white">GW</div>
          <div className="flex-1"><div className="text-sm font-medium text-white">GWC.Data.ai</div><div className="text-xs text-slate-400">Settings</div></div>
          <Settings className="h-4 w-4 text-slate-400" />
        </button>
      </div>
    </aside>
  )
}
