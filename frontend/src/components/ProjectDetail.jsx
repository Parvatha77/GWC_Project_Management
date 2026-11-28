import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ArrowRightLeft, ChevronDown, ChevronRight, GitMerge, Mail, MessageSquare, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { api, errorInfo } from '../api/client'
import { usePoll } from '../hooks/usePoll'
import { fmtDateTime } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, Empty, ErrorBox, IconButton, PillTabs, Skeleton, Spinner, TH, cx, useToast } from './ui/ui'
import MoveDialog from './MoveDialog'
import MergeProjectDialog from './MergeProjectDialog'
import ProjectOverview from './ProjectOverview'

const TABS = ['Overview', 'Activity']
const LS = 'pi-todo-done'
const loadDone = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') } catch { return {} } }
const LLM_TONE = { extracted: 'green', failed: 'red', pending: 'amber' }

function List({ title, items, tone }) {
  if (!items?.length) return null
  return (
    <div className="mb-4">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
      <ul className="space-y-1.5 text-sm">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2"><span className={cx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', tone === 'red' ? 'bg-red-500' : 'bg-blue-500')} />
            <span>{typeof x === 'string' ? x : `${x.owner ? x.owner + ': ' : ''}${x.task}`}</span></li>
        ))}
      </ul>
    </div>
  )
}

export default function ProjectDetail({ project, projects, initialTab = 'Overview', onBack, onChanged, onMerged }) {
  const toast = useToast()
  const [tab, setTab] = useState(TABS.includes(initialTab) ? initialTab : 'Overview')
  const [items, setItems] = useState(null)
  const [summary, setSummary] = useState(null)
  const [sumErr, setSumErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState({})
  const [done, setDone] = useState(loadDone)
  const [sugg, setSugg] = useState(null)
  const [suggBusy, setSuggBusy] = useState(false)
  const [sel, setSel] = useState(new Set())
  const [moveIds, setMoveIds] = useState(null)         // ids being moved (dialog open)
  const [delIds, setDelIds] = useState(null)           // ids being deleted (dialog open)
  const [delBusy, setDelBusy] = useState(false)
  const [delProject, setDelProject] = useState(false)
  const [merging, setMerging] = useState(false)

  const load = useCallback(async () => {
    const [it, s] = await Promise.all([api.projectItems(project.id), api.latestSummary(project.id)])
    setItems(it); setSummary(s)
    setSel(prev => new Set([...prev].filter(id => it.some(i => i.id === id))))
    return it
  }, [project.id])
  useEffect(() => { load().catch(() => setItems([])) }, [load])

  const pending = items?.some(i => i.llm_status === 'pending')
  usePoll(async () => { const it = await load(); onChanged?.(); return !it.some(i => i.llm_status === 'pending') },
    { interval: 5000, enabled: !!pending })

  const regenerate = async () => {
    setBusy(true); setSumErr(null)
    try { setSummary(await api.summarise(project.id)); onChanged?.() }
    catch (e) { setSumErr(errorInfo(e)) } finally { setBusy(false) }
  }
  const genSuggestions = async () => {
    setSuggBusy(true)
    try { setSugg((await api.suggestions(project.id)).suggestions) }
    catch (e) { setSugg({ error: errorInfo(e) }) } finally { setSuggBusy(false) }
  }
  const toggleTodo = k => setDone(d => { const n = { ...d, [k]: !d[k] }; localStorage.setItem(LS, JSON.stringify(n)); return n })
  const changeStatus = async status => { await api.updateProject(project.id, { status }); onChanged?.() }

  const afterChange = async msg => { setMoveIds(null); setDelIds(null); setSel(new Set()); toast(msg); await load(); onChanged?.() }
  const confirmDeleteItems = async () => {
    setDelBusy(true)
    try { await api.bulkItems({ action: 'delete', ids: delIds }); await afterChange(`Deleted ${delIds.length} item(s). They will appear again on the next fetch.`) }
    catch { toast('Delete failed', 'error') } finally { setDelBusy(false) }
  }
  const confirmDeleteProject = async () => {
    setDelBusy(true)
    try { const r = await api.deleteProject(project.id); toast(`Project deleted. ${r.deleted_items} item(s) can be fetched again.`); onChanged?.(); onBack() }
    catch { toast('Could not delete project', 'error'); setDelBusy(false) }
  }


  const allSel = items?.length > 0 && sel.size === items.length
  const toggleSel = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  return (
    <div>
      <button onClick={onBack} className="mb-4 flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"><ArrowLeft className="h-4 w-4" /> All projects</button>

      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xl font-semibold text-white shadow-sm">
            {project.name.trim().charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">{project.name}</h1>
              {pending && <Badge tone="amber"><Spinner className="h-3 w-3" /> LLM processing...</Badge>}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {project.client_name || 'No client set'}{project.pm_email && ` · ${project.pm_email}`}{project.deadline && ` · Deadline ${new Date(project.deadline).toLocaleDateString([], { dateStyle: 'medium' })}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={project.status} onChange={e => changeStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium">
            <option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option>
          </select>
          <Button onClick={() => setMerging(true)}><GitMerge className="h-4 w-4" /> Merge into...</Button>
          <Button onClick={() => setDelProject(true)}><Trash2 className="h-4 w-4" /> Delete</Button>
        </div>
      </Card>

      <div className="mb-5"><PillTabs value={tab} onChange={setTab} tabs={TABS.map(t => ({ key: t, label: t, count: t === 'Activity' && items ? items.length : undefined }))} /></div>

      {items === null && <Card className="space-y-3"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /></Card>}

      {items !== null && tab === 'Overview' && (
        <ProjectOverview project={project} items={items} summary={summary} sumErr={sumErr} busy={busy} onRegenerate={regenerate}
          sugg={sugg} suggBusy={suggBusy} onSuggest={genSuggestions} done={done} onToggleTodo={toggleTodo} />
      )}

      {items !== null && tab === 'Activity' && (
        items.length === 0 ? <Empty icon={Mail} title="No activity yet" hint="Fetch emails or chats to populate this list." /> : (
          <Card className="p-0">
            {sel.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-blue-100 bg-blue-50 px-5 py-3">
                <span className="text-sm font-medium text-blue-800">{sel.size} selected</span>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setMoveIds([...sel])}><ArrowRightLeft className="h-3.5 w-3.5" /> Move to project</Button>
                  <Button size="sm" variant="danger" onClick={() => setDelIds([...sel])}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
                  <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Button>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr className="border-b border-slate-100">
                  <th className="w-10 px-4 py-3"><input type="checkbox" className="accent-blue-600" checked={allSel} onChange={e => setSel(e.target.checked ? new Set(items.map(i => i.id)) : new Set())} /></th>
                  {['Type', 'Item', 'Date', 'LLM', ''].map(h => <th key={h} className={TH}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {items.map(i => {
                    const open = expanded[i.id]
                    const Icon = i.type === 'email' ? Mail : MessageSquare
                    return (
                      <FragmentRow key={i.id}>
                        <tr className={cx('border-b border-slate-100 hover:bg-slate-50', sel.has(i.id) && 'bg-blue-50/50')}>
                          <td className="px-4 py-3"><input type="checkbox" className="accent-blue-600" checked={sel.has(i.id)} onChange={() => toggleSel(i.id)} /></td>
                          <td className="px-4 py-3"><Badge tone={i.type === 'email' ? 'blue' : 'green'}><Icon className="h-3 w-3" />{i.type === 'email' ? 'Email' : 'Chat'}</Badge></td>
                          <td className="max-w-md px-4 py-3">
                            <button className="flex w-full items-start gap-1.5 text-left" onClick={() => setExpanded(e => ({ ...e, [i.id]: !e[i.id] }))}>
                              {open ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-slate-900">{i.subject || i.sender}</div>
                                <div className="truncate text-xs text-slate-500">{i.sender}{!open && ` · ${i.content_text}`}</div>
                              </div>
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">{fmtDateTime(i.timestamp)}</td>
                          <td className="px-4 py-3"><Badge tone={LLM_TONE[i.llm_status] || 'gray'}>{i.llm_status}</Badge></td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <IconButton label="Move to another project" onClick={() => setMoveIds([i.id])}><ArrowRightLeft className="h-4 w-4" /></IconButton>
                            <IconButton label="Delete" onClick={() => setDelIds([i.id])}><Trash2 className="h-4 w-4" /></IconButton>
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b border-slate-100 bg-slate-50/60">
                            <td /><td colSpan={5} className="px-4 py-4 text-sm">
                              <p className="whitespace-pre-wrap text-slate-700">{i.content_text}</p>
                              {i.llm_status === 'extracted' && (
                                <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                                  {i.status_line && <p className="mb-2 text-slate-600">{i.status_line}</p>}
                                  <List title="Decisions" items={i.decisions} /><List title="Action items" items={i.action_items} /><List title="Blockers" items={i.blockers} tone="red" />
                                  {i.sentiment && <Badge tone={i.sentiment === 'positive' ? 'green' : i.sentiment === 'negative' ? 'red' : 'gray'}>{i.sentiment}</Badge>}
                                </div>
                              )}
                              {i.llm_status === 'failed' && <p className="mt-2 text-xs text-red-600">LLM extraction failed - retry it from the AI Observability page.</p>}
                            </td>
                          </tr>
                        )}
                      </FragmentRow>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}

      {merging && <MergeProjectDialog project={project} projects={projects} onClose={() => setMerging(false)} onDone={onMerged} />}
      {moveIds && <MoveDialog ids={moveIds} projects={projects} currentId={project.id} onClose={() => setMoveIds(null)} onDone={afterChange} />}
      {delIds && (
        <ConfirmDialog title={`Delete ${delIds.length} item${delIds.length === 1 ? '' : 's'}?`} danger busy={delBusy} confirmLabel="Delete" onClose={() => setDelIds(null)} onConfirm={confirmDeleteItems}
          message="They are removed from this app only - nothing is deleted in Microsoft 365. They will show up again the next time you fetch emails or chats." />
      )}
      {delProject && (
        <ConfirmDialog title={`Delete "${project.name}"?`} danger busy={delBusy} confirmLabel="Delete project" onClose={() => setDelProject(false)} onConfirm={confirmDeleteProject}
          message={`This removes the project and its ${project.item_count} saved item(s) from this app only. They can be fetched again from Microsoft 365.`} />
      )}
    </div>
  )
}

// Two <tr> per item (row + expanded detail) need a keyed fragment.
function FragmentRow({ children }) { return <>{children}</> }
