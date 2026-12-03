// Things you just filed glow briefly where they land (Today). Remembered for a few seconds, on the device only.
const at = new Map<string, number>()

export const markFresh = (ids: string[]) => { const t = Date.now(); ids.forEach((id) => at.set(id, t)) }
export const isFresh = (id: string) => { const t = at.get(id); return !!t && Date.now() - t < 5000 }
