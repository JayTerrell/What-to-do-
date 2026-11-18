import { createClient } from '@supabase/supabase-js'

// Trim: values pasted with stray spaces (e.g. "KEY= https://...") must still work.
const env = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const url = env(import.meta.env.VITE_SUPABASE_URL)
const key = env(import.meta.env.VITE_SUPABASE_ANON_KEY)
export const powersyncUrl = env(import.meta.env.VITE_POWERSYNC_URL)

export const configured = Boolean(url && key && powersyncUrl)

// Session is kept in localStorage, so a signed-in user can open the app offline.
export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export const signInWithGoogle = () =>
  supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })

export const signOut = () => supabase.auth.signOut()
