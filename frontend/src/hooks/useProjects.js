import { useCallback, useEffect, useState } from 'react'
import { api, errorInfo } from '../api/client'

export function useProjects() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      setProjects(await api.projects())
      setError(null)
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { reload() }, [reload])
  return { projects, loading, error, reload }
}
