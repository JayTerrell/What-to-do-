import { useEffect, useState } from 'react'
import { db } from './db'
import { useOnline } from './useOnline'

export type SyncState = 'offline' | 'syncing' | 'synced'

export function useSyncState(): SyncState {
  const online = useOnline()
  const [status, setStatus] = useState(db.currentStatus)
  useEffect(() => db.registerListener({ statusChanged: setStatus }), [])
  if (!online) return 'offline'
  if (status.connecting) return 'syncing'
  if (!status.connected) return 'offline'
  const flow = status.dataFlowStatus
  if (flow.uploading || flow.downloading || !status.hasSynced) return 'syncing'
  return 'synced'
}
