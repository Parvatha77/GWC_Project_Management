import { Sparkles } from 'lucide-react'
import { Badge, Skeleton, cx } from './ui/ui'

const TONE = { high: 'green', medium: 'amber', low: 'red' }

/** Per-item project assignment: suggested project, other projects, or create new. */
export default function SuggestProject({ suggestion, projects, choice, onChange }) {
  if (suggestion === 'loading' || !suggestion || !choice) {
    return (
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs text-slate-500"><Sparkles className="h-3.5 w-3.5 animate-pulse" /> Suggesting project...</div>
        <Skeleton className="h-3 w-2/3" />
      </div>
    )
  }
  const suggestedId = suggestion.suggested_project_id
  const suggested = projects.find(p => p.id === suggestedId)
  const others = projects.filter(p => p.id !== suggestedId)
  const radio = (active, label, onSelect, extra) => (
    <label className={cx('flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm', active && 'bg-blue-50')}>
      <input type="radio" checked={active} onChange={onSelect} className="accent-blue-600" />
      <span className="flex-1">{label}</span>
      {extra}
    </label>
  )
  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
        <Sparkles className="h-3.5 w-3.5 text-blue-600" />
        <span className="font-medium text-slate-700">
          Suggested: {suggested ? suggested.name : suggestion.suggested_project_name || 'new project'}
        </span>
        <Badge tone={TONE[suggestion.confidence] || 'gray'}>{suggestion.confidence.toUpperCase()}</Badge>
        {suggestion.reason && <span className="text-slate-500">· {suggestion.reason}</span>}
      </div>
      {suggested && radio(choice.mode === 'existing' && choice.projectId === suggested.id,
        <>Assign to {suggested.name} <span className="text-xs text-slate-400">(suggested)</span></>,
        () => onChange({ mode: 'existing', projectId: suggested.id }))}
      {others.map(p => radio(choice.mode === 'existing' && choice.projectId === p.id,
        <>Assign to {p.name}</>, () => onChange({ mode: 'existing', projectId: p.id })))}
      {radio(choice.mode === 'new', <>Create new project</>,
        () => onChange({ mode: 'new', name: choice.name || suggestion.suggested_project_name || '' }),
        choice.mode === 'new' && (
          <input value={choice.name || ''} onChange={e => onChange({ mode: 'new', name: e.target.value })}
            placeholder="Project name" className="w-44 rounded border border-slate-300 px-2 py-0.5 text-sm" />
        ))}
    </div>
  )
}
