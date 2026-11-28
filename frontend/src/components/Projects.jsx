import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FolderPlus, GitMerge, Mail, MessageSquare, Sparkles, Trash2 } from 'lucide-react'
import { api, errorInfo } from '../api/client'
import { useProjects } from '../hooks/useProjects'
import { usePoll } from '../hooks/usePoll'
import { ago, fmtDate } from '../lib/format'
import { Badge, Button, Card, ConfirmDialog, Empty, ErrorBox, IconButton, PageHeader, PillTabs, Skeleton, Spinner, TH, useToast } from './ui/ui'
import FetchPanel from './FetchPanel'
import MergeProjectDialog from './MergeProjectDialog'
import ProjectDetail from './ProjectDetail'

const STATUS_TONE = { active: 'green', paused: 'amber', completed: 'gray' }
const SORTS = {
  recent: ['Last activity', (a, b) => (b.last_activity || '').localeCompare(a.last_activity || '')],
  name: ['Name', (a, b) => a.name.localeCompare(b.name)],
  items: ['Most items', (a, b) => b.item_count - a.item_count],
}

function NewProjectForm({ onCreated, onCancel }) {
  const [f, setF] = useState({ name: '', client_name: '', keywords: '', pm_email: '', deadline: '' })
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.createProject({ ...f, keywords: f.keywords.split(',').map(s => s.trim()).filter(Boolean), deadline: f.deadline || null })
      onCreated()
    } catch (err) { toast(errorInfo(err).message || 'Could not create project', 'error') } finally { setBusy(false) }
  }
  const input = (k, label, type = 'text') => (
    <label className="text-xs font-medium text-slate-600">{label}
      <input type={type} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} required={k === 'name'}
        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
    </label>
  )
  return (
    <Card className="mb-5">
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {input('name', 'Project name')}{input('client_name', 'Client')}{input('keywords', 'Keywords (comma-separated)')}
        {input('pm_email', 'PM email', 'email')}{input('deadline', 'Deadline (optional)', 'date')}
        <div className="flex items-end justify-end gap-2">
          <Button type="button" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" type="submit" loading={busy}>Create project</Button>
        </div>
      </form>
    </Card>
  )
}

export default function Projects() {
  const { projects, loading, error, reload } = useProjects()
  const [params, setParams] = useSearchParams()
  const [panel, setPanel] = useState(null)          // 'email' | 'chat' | null
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [toDelete, setToDelete] = useState(null)
  const [toMerge, setToMerge] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const toast = useToast()
  const processing = projects.some(p => p.pending_items > 0)

  // Poll every 5s until LLM extraction has finished for every saved item (never blocks the UI).
  usePoll(async () => {
    const list = await api.projects()
    reload(true)
    if (!list.some(p => p.pending_items > 0)) { toast('LLM extraction finished'); return true }
    return false
  }, { interval: 5000, enabled: processing })

  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter(p => p.status === 'active').length,
    paused: projects.filter(p => p.status === 'paused').length,
    completed: projects.filter(p => p.status === 'completed').length,
  }), [projects])
  const rows = useMemo(() => projects.filter(p => filter === 'all' || p.status === filter).sort(SORTS[sort][1]), [projects, filter, sort])

  const openId = params.get('open')
  const open = projects.find(p => p.id === openId)
  if (open) {
    return <ProjectDetail project={open} projects={projects} initialTab={params.get('tab') || 'Summary'}
      onBack={() => setParams({})} onChanged={() => reload(true)}
      onMerged={(msg, targetId) => { toast(msg); reload(true); setParams({ open: targetId }) }} />
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      const r = await api.deleteProject(toDelete.id)
      toast(`Project deleted. ${r.deleted_items} item(s) can be fetched again.`)
      setToDelete(null); reload(true)
    } catch { toast('Could not delete project', 'error') } finally { setDeleting(false) }
  }

  return (
    <div>
      <PageHeader title="Projects" subtitle="Track and manage every project's emails, chats and AI insights"
        actions={<Button onClick={() => setCreating(c => !c)}><FolderPlus className="h-4 w-4" /> New project</Button>} />

      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-semibold">Live intake</div>
          <div className="text-sm text-slate-500">Pull new messages from Microsoft 365, review the suggested project, then save.</div>
        </div>
        <div className="flex gap-3">
          <Button variant="primary" size="lg" disabled={!!panel} onClick={() => setPanel('email')}><Mail className="h-5 w-5" /> Fetch Emails</Button>
          <Button variant="green" size="lg" disabled={!!panel} onClick={() => setPanel('chat')}><MessageSquare className="h-5 w-5" /> Fetch Chats</Button>
        </div>
      </Card>

      {creating && <NewProjectForm onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); reload(true) }} />}

      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <PillTabs value={filter} onChange={setFilter} tabs={[
            { key: 'all', label: 'All', count: counts.all }, { key: 'active', label: 'Active', count: counts.active },
            { key: 'paused', label: 'Paused', count: counts.paused }, { key: 'completed', label: 'Completed', count: counts.completed }]} />
          <label className="flex items-center gap-2 text-sm text-slate-500">Sort by
            <select value={sort} onChange={e => setSort(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800">
              {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        </div>

        {error && <div className="p-5"><ErrorBox title="Unable to reach the backend" message={error.message} onRetry={() => reload()} /></div>}
        {loading && <div className="space-y-4 p-5">{[0, 1, 2].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>}
        {!loading && !error && projects.length === 0 && (
          <div className="p-6"><Empty icon={FolderPlus} title="Create your first project to get started"
            hint="Or fetch emails and chats - the app will suggest projects for you.">
            <Button variant="primary" onClick={() => setCreating(true)}>Create project</Button></Empty></div>
        )}
        {!loading && !error && projects.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="border-b border-slate-100">
                {['Project', 'Client', 'Items', 'Status', 'Last activity', 'Deadline', ''].map(h => <th key={h} className={TH}>{h}</th>)}
              </tr></thead>
              <tbody>
                {rows.map(p => (
                  <tr key={p.id} onClick={() => setParams({ open: p.id })} className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className="px-4 py-4">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="mono text-xs text-slate-400">{p.id.slice(0, 8)}</div>
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-600">{p.client_name || '—'}</td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="blue"><Mail className="h-3 w-3" />{p.email_count}</Badge>
                        <Badge tone="green"><MessageSquare className="h-3 w-3" />{p.chat_count}</Badge>
                        {p.pending_items > 0 && <Badge tone="amber"><Spinner className="h-3 w-3" /> processing</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-4"><Badge tone={STATUS_TONE[p.status] || 'gray'}>{p.status}</Badge></td>
                    <td className="px-4 py-4 text-sm text-slate-600">{ago(p.last_activity)}</td>
                    <td className="px-4 py-4 text-sm text-slate-600">{fmtDate(p.deadline)}</td>
                    <td className="px-4 py-4 text-right" onClick={e => e.stopPropagation()}>
                      <span className="inline-flex items-center gap-3">
                        <button onClick={() => setParams({ open: p.id })} className="font-semibold text-blue-600 hover:underline">View</button>
                        <IconButton label="Merge into another project" onClick={() => setToMerge(p)}><GitMerge className="h-4 w-4" /></IconButton>
                        <IconButton label="Delete project" onClick={() => setToDelete(p)}><Trash2 className="h-4 w-4" /></IconButton>
                      </span>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">No projects with this status.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {processing && <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500"><Sparkles className="h-3.5 w-3.5" /> LLM extraction runs in the background; this page refreshes every 5 seconds.</p>}

      {toDelete && (
        <ConfirmDialog title={`Delete "${toDelete.name}"?`} danger busy={deleting} confirmLabel="Delete project" onClose={() => setToDelete(null)} onConfirm={confirmDelete}
          message={`This removes the project and its ${toDelete.item_count} saved item(s) from this app only. Nothing is deleted in Microsoft 365, and the messages will appear again the next time you fetch.`} />
      )}
      {toMerge && <MergeProjectDialog project={toMerge} projects={projects} onClose={() => setToMerge(null)}
        onDone={(msg, targetId) => { toast(msg); setToMerge(null); reload(true); setParams({ open: targetId }) }} />}
      {panel && <FetchPanel kind={panel} projects={projects} onClose={() => setPanel(null)} onSaved={() => reload(true)} />}
    </div>
  )
}
