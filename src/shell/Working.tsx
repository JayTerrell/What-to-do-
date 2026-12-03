import { Orb } from './Orb'

/** Three soft dots after a label: "Sorting..." */
export const Ellipsis = () => <span className="ell" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>

/** Something is happening: the orb breathes and the label says what. `inline` sits under content instead of centered. */
export function Working({ label, inline }: { label: string; inline?: boolean }) {
  return (
    <div className={`working${inline ? ' inline' : ''}`} role="status" aria-live="polite">
      <Orb size={inline ? 22 : 64} />
      <span className="working-label">{label}<Ellipsis /></span>
    </div>
  )
}

/** A spinner for buttons that are busy. */
export const Spinner = () => <span className="spin" aria-hidden="true" />

/** A check that draws itself. */
export function SavedMark({ size = 56 }: { size?: number }) {
  return (
    <svg className="saved-mark" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="16" cy="16" r="15" />
      <path d="m8 16 5 5 11-12" />
    </svg>
  )
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
