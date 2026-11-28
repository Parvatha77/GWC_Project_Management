import { useState } from 'react'
import { api, errorInfo } from '../api/client'
import { Button, Modal } from './ui/ui'

/** Move one or more saved items to another (or a new) project. */
export default function MoveDialog({ ids, projects, currentId, onClose, onDone }) {
  const targets = projects.filter(p => p.id !== currentId)
  const [target, setTarget] = useState(targets[0]?.id || '__new__')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async () => {
    setBusy(true); setErr('')
    try {
      let pid = target
      if (target === '__new__') {
        if (!newName.trim()) { setErr('Enter a name for the new project'); setBusy(false); return }
        pid = (await api.createProject({ name: newName.trim(), client_name: '', keywords: [], pm_email: '' })).id
      }
      await api.bulkItems({ action: 'move', ids, project_id: pid })
      const name = target === '__new__' ? newName.trim() : projects.find(p => p.id === pid)?.name
      onDone(`Moved ${ids.length} item${ids.length === 1 ? '' : 's'} to ${name}`)
    } catch (e) { setErr(errorInfo(e).message || 'Move failed'); setBusy(false) }
  }

  return (
    <Modal title={`Move ${ids.length} item${ids.length === 1 ? '' : 's'} to another project`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Move</Button></>}>
      <label className="block text-sm font-medium text-slate-700">Destination project
        <select value={target} onChange={e => setTarget(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
          {targets.map(p => <option key={p.id} value={p.id}>{p.name}{p.client_name ? ` - ${p.client_name}` : ''}</option>)}
          <option value="__new__">+ Create new project...</option>
        </select>
      </label>
      {target === '__new__' && (
        <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="New project name"
          className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
      )}
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
    </Modal>
  )
}
