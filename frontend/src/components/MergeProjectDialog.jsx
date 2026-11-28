import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { api, errorInfo } from '../api/client'
import { Button, Modal } from './ui/ui'

/** Merge `project` INTO another project: all its items move across and this project is removed. */
export default function MergeProjectDialog({ project, projects, onClose, onDone }) {
  const targets = projects.filter(p => p.id !== project.id)
  const [targetId, setTargetId] = useState(targets[0]?.id || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const target = targets.find(p => p.id === targetId)

  const submit = async () => {
    setBusy(true); setErr('')
    try {
      const r = await api.mergeProject(project.id, targetId)
      onDone(`Merged "${project.name}" into "${target.name}" (${r.moved_items} item${r.moved_items === 1 ? '' : 's'} moved)`, targetId)
    } catch (e) { setErr(errorInfo(e).message || 'Merge failed'); setBusy(false) }
  }

  return (
    <Modal title="Merge into another project" onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={busy} disabled={!targetId} onClick={submit}>Merge projects</Button></>}>
      {targets.length === 0 ? (
        <p className="text-sm text-slate-600">There is no other project to merge into. Create one first.</p>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
            <div className="min-w-0 flex-1 truncate font-medium">{project.name}</div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1 truncate font-medium text-blue-700">{target?.name}</div>
          </div>
          <label className="block text-sm font-medium text-slate-700">Merge into
            <select value={targetId} onChange={e => setTargetId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
              {targets.map(p => <option key={p.id} value={p.id}>{p.name}{p.client_name ? ` - ${p.client_name}` : ''} ({p.item_count} items)</option>)}
            </select>
          </label>
          <p className="mt-3 text-sm text-slate-600">
            All {project.item_count} item{project.item_count === 1 ? '' : 's'} move to <b>{target?.name}</b>, keywords are combined,
            and <b>{project.name}</b> is removed. Nothing is deleted in Microsoft 365.
          </p>
        </>
      )}
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
    </Modal>
  )
}
