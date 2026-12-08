import { useCallback, useEffect, useRef, useState, type DependencyList, type Dispatch, type SetStateAction } from "react"
import { errorText } from "./format"

export type LoadState<T> = {
  data: T | null
  loading: boolean
  /** A sentence ready to show; null when the last load worked. */
  error: string | null
  reload: () => void
  setData: Dispatch<SetStateAction<T | null>>
}

/**
 * Loads something when the page opens and whenever `deps` change.
 * A reload keeps the data already on screen, so lists do not flash empty.
 */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList = []): LoadState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const loadRef = useRef(load)

  useEffect(() => {
    loadRef.current = load
  })

  useEffect(() => {
    let alive = true
    setLoading(true)
    loadRef
      .current()
      .then((result) => {
        if (!alive) return
        setData(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!alive) return
        setError(errorText(err, "Nu am putut încărca datele. Încearcă din nou."))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((value) => value + 1), [])

  return { data, loading, error, reload, setData }
}
