/** Shared blueprint atmosphere — matches contact page. */
export function PageAmbient() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[#eef4fc]" />
      <div className="ambient-dots-field" aria-hidden />
      <div className="home-color-field home-color-field--cyan opacity-[0.48]" />
      <div className="home-color-field home-color-field--violet opacity-[0.28]" />
      <div className="home-color-field home-color-field--rose opacity-[0.2]" />
      <div className="home-color-vignette opacity-35" />
    </div>
  )
}
