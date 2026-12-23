import { useCallback, useEffect, useState } from 'react'

const FALLBACK_API_ORIGIN = 'https://jazjimenez-cloud-resume.jztnjmnz.workers.dev'
const VISIT_SESSION_KEY = 'kwarto-visit-counted'

export type EdgeTelemetry = {
  colo: string
  city: string | null
  country: string | null
  protocol: string
  tls: string | null
  visits: number | null
  d1Ms: number | null
  r2Ms: number | null
  r2Ready: boolean
  roundTripMs: number
  stack: string
}

export function getApiBase(): string {
  if (typeof window === 'undefined') return ''
  const host = window.location.hostname
  if (host.endsWith('.github.io') || host === 'localhost' || host === '127.0.0.1') {
    return FALLBACK_API_ORIGIN
  }
  return ''
}

export async function recordVisitOnce(): Promise<number | null> {
  if (typeof window === 'undefined') return null
  const base = getApiBase()
  const alreadyCounted = sessionStorage.getItem(VISIT_SESSION_KEY) === '1'
  const method = alreadyCounted ? 'GET' : 'POST'
  const res = await fetch(`${base}/api/visits`, {
    method,
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) return null
  const data = (await res.json()) as { count?: number }
  if (typeof data.count === 'number') {
    if (!alreadyCounted) sessionStorage.setItem(VISIT_SESSION_KEY, '1')
    return data.count
  }
  return null
}

export async function fetchEdgeTelemetry(): Promise<EdgeTelemetry> {
  const base = getApiBase()
  const t0 = performance.now()
  const res = await fetch(`${base}/api/edge`, {
    headers: { Accept: 'application/json' },
  })
  const roundTripMs = Math.round(performance.now() - t0)
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`)
  }
  const data = (await res.json()) as Omit<EdgeTelemetry, 'roundTripMs'>
  return { ...data, roundTripMs }
}

export function useEdgeTelemetry() {
  const [data, setData] = useState<EdgeTelemetry | null>(null)
  const [tracing, setTracing] = useState(false)

  const trace = useCallback(async () => {
    setTracing(true)
    try {
      const next = await fetchEdgeTelemetry()
      setData(next)
    } catch {
      // Keep previous reading or stay quiet when offline.
    } finally {
      setTracing(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await recordVisitOnce()
        const next = await fetchEdgeTelemetry()
        if (alive) setData(next)
      } catch {
        // Offline or blocked — render nothing extra.
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  return { data, tracing, trace }
}
