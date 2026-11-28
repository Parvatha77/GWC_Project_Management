import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { api } from './api/client'
import Sidebar from './components/Sidebar'
import GlobalSearch from './components/GlobalSearch'
import Analytics from './components/Analytics'
import Projects from './components/Projects'
import Observability from './components/Observability'
import { Badge, ToastProvider } from './components/ui/ui'

function TopBar() {
  const [h, setH] = useState(null)
  useEffect(() => { api.health().then(setH).catch(() => setH({ ok: false })) }, [])
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-slate-100/90 px-8 py-4 backdrop-blur">
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-2">
        {h?.ok === false && <Badge tone="red">Backend offline</Badge>}
        {h?.ok && <Badge tone="green">Live data</Badge>}
        {h?.ok && !h.llm_configured && <Badge tone="amber">LLM not configured</Badge>}
        {h?.bot_email && <span className="hidden text-sm text-slate-500 md:inline">{h.bot_email}</span>}
      </div>
    </header>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <div className="flex min-h-screen bg-slate-100">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <TopBar />
          <main className="w-full px-8 py-8">
            <Routes>
              <Route path="/" element={<Analytics />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/observability" element={<Observability />} />
            </Routes>
          </main>
        </div>
      </div>
    </ToastProvider>
  )
}
