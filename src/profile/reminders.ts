import { supabase } from '../supabase'
import { saveProfile } from './profile'

// Reminders by web push. The phone subscribes once; the `push` function sends at your local times.

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const toBytes = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Ask permission, subscribe this phone, save it, and turn reminders on. Needs a connection. */
export async function enableReminders(userId: string) {
  if (!pushSupported()) throw new Error('This browser cannot show reminders. On iPhone, add Life OS to the Home Screen first.')
  if (!navigator.onLine) throw new Error('Turning on reminders needs a connection.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications are blocked. Allow them for Life OS in your phone settings, then try again.')
  const { data, error } = await supabase.functions.invoke<{ publicKey: string }>('push', { body: { action: 'key' } })
  if (error || !data?.publicKey) throw new Error('Could not reach the reminder service. Try again in a moment.')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.publicKey) }))
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error: saveError } = await supabase.from('push_subscriptions').upsert(
    { user_id: userId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' })
  if (saveError) throw new Error('Could not save this phone for reminders. Try again in a moment.')
  await saveProfile(userId, { reminders_on: 1, tz: timeZone() })
}

/** Turn reminders off and forget this phone. */
export async function disableReminders(userId: string) {
  await saveProfile(userId, { reminders_on: 0 })
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      await sub.unsubscribe()
    }
  } catch { /* offline: the server drops dead subscriptions on its own */ }
}
