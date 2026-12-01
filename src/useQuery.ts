import { useEffect, useState } from 'react'
import { db } from './db'

/** Live query on the on-device database: undefined until the first result, then rows. */
export function useQueryResult<T>(sql: string, params: unknown[] = []): T[] | undefined {
  const [rows, setRows] = useState<T[] | undefined>(undefined)
  const key = JSON.stringify(params)
  useEffect(() => {
    const ctrl = new AbortController()
    db.watch(sql, JSON.parse(key), { onResult: (r) => setRows((r.rows?._array ?? []) as T[]) }, { signal: ctrl.signal })
    return () => ctrl.abort()
  }, [sql, key])
  return rows
}

/** Live query on the on-device database. Re-runs on local writes and on synced changes. */
export function useQuery<T>(sql: string, params: unknown[] = []): T[] {
  return useQueryResult<T>(sql, params) ?? []
}
