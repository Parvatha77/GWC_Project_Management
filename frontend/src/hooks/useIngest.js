import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorInfo } from '../api/client'

// Normalise email / chat payloads into one display shape.
function normalise(kind, raw) {
  if (kind === 'email') {
    return { key: raw.id, kind: 'email', type: 'email', title: raw.subject, from: raw.from,
      preview: raw.body_preview, text: raw.body_text, ts: raw.received_at, attachments: raw.attachments || [] }
  }
  return { key: raw.id, kind: 'chat', type: 'chat_message', title: raw.chat_label, from: raw.sender,
    preview: raw.text, text: raw.text, ts: raw.sent_at, attachments: raw.attachments || [] }
}

function defaultChoice(s) {
  if (!s) return { mode: 'new', name: '' }
  if (s.suggested_project_id && s.confidence !== 'low')
    return { mode: 'existing', projectId: s.suggested_project_id }
  return { mode: 'new', name: s.suggested_project_name || '' }
}

/** Fetch from Microsoft 365, then auto-suggest a project per item (before the user saves). */
export function useIngest(kind, projects) {
  const [phase, setPhase] = useState('fetching')   // fetching | ready | error
  const [error, setError] = useState(null)
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState({})
  const [suggestions, setSuggestions] = useState({})  // key -> suggestion | 'loading'
  const [choices, setChoices] = useState({})
  const projectsRef = useRef(projects)
  projectsRef.current = projects

  const run = useCallback(async () => {
    setPhase('fetching'); setError(null); setItems([]); setSuggestions({}); setChoices({})
    let list
    try {
      const data = await (kind === 'email' ? api.ingestEmails() : api.ingestChats())
      list = data.items.map(r => normalise(kind, r))
    } catch (e) {
      setError(errorInfo(e)); setPhase('error'); return
    }
    setItems(list)
    setSelected(Object.fromEntries(list.map(i => [i.key, true])))
    setSuggestions(Object.fromEntries(list.map(i => [i.key, 'loading'])))
    setPhase('ready')

    const existing = projectsRef.current.map(p => ({ id: p.id, name: p.name, client: p.client_name, keywords: p.keywords }))
    const queue = [...list]
    const worker = async () => {
      while (queue.length) {
        const it = queue.shift()
        let s
        try {
          s = await api.suggestProject({ content_text: `${it.title}\n${it.text}`.slice(0, 4000), existing_projects: existing })
        } catch {
          s = { suggested_project_id: null, suggested_project_name: '', confidence: 'low', reason: 'Suggestion unavailable' }
        }
        setSuggestions(prev => ({ ...prev, [it.key]: s }))
        setChoices(prev => ({ ...prev, [it.key]: defaultChoice(s) }))
      }
    }
    await Promise.all([worker(), worker(), worker()])   // 3 parallel suggestion calls
  }, [kind])

  useEffect(() => { run() }, [run])

  return {
    phase, error, items, selected, suggestions, choices, retry: run,
    toggle: key => setSelected(s => ({ ...s, [key]: !s[key] })),
    toggleAll: v => setSelected(Object.fromEntries(items.map(i => [i.key, v]))),
    setChoice: (key, c) => setChoices(prev => ({ ...prev, [key]: c })),
  }
}
