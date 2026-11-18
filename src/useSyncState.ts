import { useEffect, useState } from 'react'
import { db } from './db'
import { useOnline } from './useOnline'

export type SyncState = 'offline' | 'syncing' | 'synced'

export function useSyncState(): { state: SyncState; error?: string } {
  const online = useOnline()
  const [status, setStatus] = useState(db.currentStatus)
  useEffect(() => db.registerListener({ statusChanged: setStatus }), [])
  const flow = status.dataFlowStatus
  const err = flow.downloadError ?? flow.uploadError
  const error = err ? String((err as Error).message ?? err) : undefined
  if (!online) return { state: 'offline' }
  if (status.connecting) return { state: 'syncing', error }
  if (!status.connected) return { state: 'offline', error }
  if (flow.uploading || flow.downloading || !status.hasSynced) return { state: 'syncing', error }
  return { state: 'synced' }
}
