// One-time "Chat" hint. Per-device convenience only, so localStorage is fine.
const KEY = 'lifeos.chatHintSeen'
export const hintSeen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }
export const markHintSeen = () => { try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } }
