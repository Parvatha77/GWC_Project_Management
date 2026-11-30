import axios from 'axios'

// Single place to configure the backend URL: set VITE_API_URL (e.g. https://my-api.onrender.com).
// If unset, falls back to '/api' which the Vite dev server proxies to localhost:8000.
const API_ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
const http = axios.create({ baseURL: `${API_ROOT}/api`, timeout: 90000 })

// Normalise errors so the UI can show a useful message.
export function errorInfo(e) {
  const d = e?.response?.data?.detail
  if (d && typeof d === 'object') return { code: d.error || 'error', message: d.message || '' }
  if (typeof d === 'string') return { code: 'error', message: d }
  return { code: e?.code || 'network', message: e?.message || 'Request failed' }
}

export const api = {
  health: () => http.get('/health').then(r => r.data),
  projects: () => http.get('/projects').then(r => r.data),
  createProject: body => http.post('/projects', body).then(r => r.data),
  updateProject: (id, body) => http.patch(`/projects/${id}`, body).then(r => r.data),
  projectItems: id => http.get(`/projects/${id}/items`).then(r => r.data),
  latestSummary: id => http.get(`/projects/${id}/summary`).then(r => r.data),
  summarise: id => http.post(`/projects/${id}/summarise`).then(r => r.data),
  suggestions: id => http.post(`/projects/${id}/summarise`, null, { params: { variant: 'suggestions' } }).then(r => r.data),
  ingestEmails: () => http.post('/ingest/emails').then(r => r.data),
  ingestChats: () => http.post('/ingest/chats').then(r => r.data),
  suggestProject: body => http.post('/suggest-project', body).then(r => r.data),
  saveItem: body => http.post('/items', body).then(r => r.data),
  retryItem: id => http.post(`/items/${id}/retry`).then(r => r.data),
  moveItem: (id, project_id) => http.patch(`/items/${id}`, { project_id }).then(r => r.data),
  deleteItem: id => http.delete(`/items/${id}`).then(r => r.data),
  bulkItems: body => http.post('/items/bulk', body).then(r => r.data),
  deleteProject: id => http.delete(`/projects/${id}`).then(r => r.data),
  mergeProject: (id, target_id) => http.post(`/projects/${id}/merge`, { target_id }).then(r => r.data),
  search: q => http.get('/search', { params: { q } }).then(r => r.data),
  analytics: () => http.get('/analytics').then(r => r.data),
  observability: () => http.get('/observability').then(r => r.data),
}
