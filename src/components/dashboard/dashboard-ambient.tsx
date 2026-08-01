/** Portal background — dots only, matching the public site grid. */
export function DashboardAmbient() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[#eef4fc] dark:bg-[#070b14]" />
      <div className="ambient-dots-field opacity-100 dark:opacity-55" />
    </div>
  )
}
