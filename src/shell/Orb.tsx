// The living orb from the design boards (Chat pill). Motion stops under reduced-motion.
export function Orb({ size = 28 }: { size?: number }) {
  return (
    <span className="orb" aria-hidden="true" style={{ width: size, height: size }}>
      <span className="halo" />
      <span className="ring" />
      <span className="body"><span className="spin" /><span className="b1" /><span className="b2" /></span>
    </span>
  )
}
