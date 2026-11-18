import { UpdateType, type AbstractPowerSyncDatabase, type PowerSyncBackendConnector } from '@powersync/web'
import { supabase } from './supabase'

// Postgres error codes that will never succeed on retry (bad data, RLS refusal).
// Those writes are dropped so one bad row can't block the whole upload queue.
const FATAL = [/^22...$/, /^23...$/, /^42501$/]

export class SupabaseConnector implements PowerSyncBackendConnector {
  async fetchCredentials() {
    const { data, error } = await supabase.auth.getSession()
    if (error || !data.session) return null
    return {
      endpoint: import.meta.env.VITE_POWERSYNC_URL as string,
      token: data.session.access_token,
    }
  }

  async uploadData(db: AbstractPowerSyncDatabase) {
    const tx = await db.getNextCrudTransaction()
    if (!tx) return
    try {
      for (const op of tx.crud) {
        const table = supabase.from(op.table)
        const res =
          op.op === UpdateType.PUT
            ? await table.upsert({ ...op.opData, id: op.id })
            : op.op === UpdateType.PATCH
              ? await table.update(op.opData!).eq('id', op.id)
              : await table.delete().eq('id', op.id)
        if (res.error) throw res.error
      }
      await tx.complete()
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code && FATAL.some((r) => r.test(code))) {
        console.error('Dropping write Supabase rejected:', e)
        await tx.complete()
      } else {
        throw e // network or temporary error: PowerSync retries later
      }
    }
  }
}
