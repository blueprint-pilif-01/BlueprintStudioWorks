type BulbSvgProps = {
  className?: string
}

export function BrokenBulbIllustration({ className }: BulbSvgProps) {
  return (
    <svg
      viewBox="0 0 240 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="bulb-glass-broken" x1="120" y1="40" x2="120" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff8e8" stopOpacity="0.95" />
          <stop offset="1" stopColor="#d8ecff" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="bulb-metal-broken" x1="120" y1="210" x2="120" y2="320" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b8bfd4" />
          <stop offset="1" stopColor="#6f778c" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="300" rx="72" ry="14" fill="#0a1628" fillOpacity="0.35" />
      <path
        d="M72 118c0-44 21-74 48-74s48 30 48 74c0 24-8 42-18 58l-8 14c-6 10-10 22-10 34h-24c0-12-4-24-10-34l-8-14c-10-16-18-34-18-58Z"
        fill="url(#bulb-glass-broken)"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="2"
      />
      <path
        d="M98 92l18 36M142 88l-22 40M118 56l4 48"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M108 118c6 8 18 8 24 0"
        stroke="#8e94a5"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="96" y="206" width="48" height="28" rx="6" fill="url(#bulb-metal-broken)" />
      <rect x="102" y="234" width="36" height="52" rx="8" fill="url(#bulb-metal-broken)" />
      {[248, 262, 276, 290].map((y) => (
        <rect key={y} x="98" y={y} width="44" height="4" rx="2" fill="#52586a" fillOpacity="0.85" />
      ))}
      <path
        d="M88 170l-28 22M152 168l30 24"
        stroke="rgba(255,255,255,0.25)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="4 6"
      />
    </svg>
  )
}

export function NormalBulbIllustration({ className }: BulbSvgProps) {
  return (
    <svg
      viewBox="0 0 240 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="bulb-glass-normal" x1="120" y1="40" x2="120" y2="200" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff9ee" stopOpacity="0.98" />
          <stop offset="1" stopColor="#dff4ff" stopOpacity="0.62" />
        </linearGradient>
        <linearGradient id="bulb-metal-normal" x1="120" y1="210" x2="120" y2="320" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c5cce0" />
          <stop offset="1" stopColor="#7a8298" />
        </linearGradient>
        <radialGradient id="bulb-filament-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(120 128) rotate(90) scale(42)">
          <stop stopColor="#ffe7a6" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffe7a6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="120" cy="300" rx="72" ry="14" fill="#0a1628" fillOpacity="0.35" />
      <circle cx="120" cy="128" r="42" fill="url(#bulb-filament-glow)" />
      <path
        d="M72 118c0-44 21-74 48-74s48 30 48 74c0 24-8 42-18 58l-8 14c-6 10-10 22-10 34h-24c0-12-4-24-10-34l-8-14c-10-16-18-34-18-58Z"
        fill="url(#bulb-glass-normal)"
        stroke="rgba(255,255,255,0.42)"
        strokeWidth="2"
      />
      <path
        d="M108 118c6 8 18 8 24 0"
        stroke="#ffe7a6"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path d="M112 108c4-10 12-10 16 0" stroke="#c8b4f8" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M128 108c4-10 12-10 16 0" stroke="#c8b4f8" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="96" y="206" width="48" height="28" rx="6" fill="url(#bulb-metal-normal)" />
      <rect x="102" y="234" width="36" height="52" rx="8" fill="url(#bulb-metal-normal)" />
      {[248, 262, 276, 290].map((y) => (
        <rect key={y} x="98" y={y} width="44" height="4" rx="2" fill="#52586a" fillOpacity="0.85" />
      ))}
    </svg>
  )
}
