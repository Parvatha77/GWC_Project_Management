export function ago(ts) {
  if (!ts) return '—'
  const d = (Date.now() - new Date(ts.endsWith('Z') ? ts : ts + 'Z').getTime()) / 1000
  if (d < 60) return 'just now'
  if (d < 3600) return `${Math.floor(d / 60)}m ago`
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`
  if (d < 86400 * 60) return `${Math.floor(d / 86400)}d ago`
  return `${Math.floor(d / (86400 * 30))}mo ago`
}

export const fmtDateTime = ts =>
  new Date(ts.endsWith('Z') ? ts : ts + 'Z').toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

export const fmtDate = ts => (ts ? new Date(ts).toLocaleDateString([], { dateStyle: 'medium' }) : '—')
