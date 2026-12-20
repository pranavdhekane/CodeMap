interface IllustrationProps {
  className?: string
  inverted?: boolean
}

const COMPASS_TICKS = Array.from({ length: 48 }, (_, i) => {
  const angle = (i * 360) / 48
  const major = i % 6 === 0
  const r1 = major ? 74 : 80
  const r2 = 88
  const rad = (angle * Math.PI) / 180
  return {
    x1: 210 + r1 * Math.cos(rad),
    y1: 145 + r1 * Math.sin(rad),
    x2: 210 + r2 * Math.cos(rad),
    y2: 145 + r2 * Math.sin(rad),
    major,
  }
})

const PRISM_LAYERS = [0, 1, 2, 3, 4, 5]

/** Cohesive fine-line cartographic compass + constellation network. */
export function ConstellationCompass({
  className = "",
  inverted = false,
}: IllustrationProps) {
  const stroke = inverted ? "var(--canvas-ink)" : "currentColor"
  const bg = inverted ? "var(--canvas-bg)" : "var(--editorial-paper)"
  const accent = inverted ? "var(--canvas-accent)" : "var(--editorial-accent)"

  return (
    <svg
      viewBox="0 0 420 290"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <g stroke={stroke} strokeLinecap="round">
        {/* Outer topographic contour ellipses */}
        <ellipse
          cx="210"
          cy="145"
          rx="168"
          ry="112"
          strokeWidth="0.8"
          strokeOpacity="0.28"
          strokeDasharray="2 5"
        />
        <ellipse
          cx="210"
          cy="145"
          rx="132"
          ry="92"
          transform="rotate(-12 210 145)"
          strokeWidth="0.95"
          strokeOpacity="0.45"
        />
        {/* Geodesic routes */}
        <path
          d="M44 196 C112 104, 178 214, 248 118 C294 56, 336 88, 378 72"
          strokeWidth="1.2"
        />
        <path
          d="M68 82 C136 122, 162 46, 210 145 C254 236, 304 198, 366 218"
          strokeWidth="1.05"
          strokeDasharray="4 4"
        />
        {/* Fine graduated compass dial */}
        <circle cx="210" cy="145" r="88" strokeWidth="1.25" />
        <circle cx="210" cy="145" r="74" strokeWidth="0.9" strokeOpacity="0.7" />
        {COMPASS_TICKS.map((t, i) => (
          <line
            key={i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            strokeWidth={t.major ? "1.3" : "0.8"}
            strokeOpacity={t.major ? "0.95" : "0.45"}
          />
        ))}
        {/* Cardinal compass star */}
        <polygon
          points="210,82 220,135 273,145 220,155 210,208 200,155 147,145 200,135"
          fill={bg}
          strokeWidth="1.25"
        />
        <polygon
          points="210,98 216,139 257,145 216,151 210,192 204,151 163,145 204,139"
          strokeWidth="0.8"
          strokeOpacity="0.55"
        />
        <line x1="210" y1="22" x2="210" y2="268" strokeWidth="0.75" strokeOpacity="0.25" />
        <line x1="24" y1="145" x2="396" y2="145" strokeWidth="0.75" strokeOpacity="0.25" />
        {/* Satellite nodes */}
        <circle cx="102" cy="112" r="6" fill={bg} strokeWidth="1.25" />
        <circle cx="316" cy="94" r="7" fill={bg} strokeWidth="1.25" />
        <circle cx="318" cy="204" r="5" fill={bg} strokeWidth="1.25" />
        <circle cx="116" cy="212" r="4.5" fill={bg} strokeWidth="1.25" />
      </g>
      <circle cx="210" cy="145" r="4.5" fill={accent} />
      <circle cx="316" cy="94" r="2.8" fill={accent} />
      <circle cx="138" cy="64" r="4" fill={accent} />
      <circle cx="358" cy="138" r="3.2" fill={accent} />
      <circle cx="76" cy="192" r="3.5" fill={accent} />
      <circle cx="268" cy="242" r="3.8" fill={accent} />
    </svg>
  )
}

/** Cohesive fine-line interlocking orbital astrolabe for cycles & call graphs. */
export function AstrolabeCycle({
  className = "",
  inverted = true,
}: IllustrationProps) {
  const stroke = inverted ? "var(--canvas-ink)" : "currentColor"
  const bg = inverted ? "var(--canvas-bg)" : "var(--editorial-paper)"
  const accent = inverted ? "var(--canvas-accent)" : "var(--editorial-accent)"

  return (
    <svg
      viewBox="0 0 420 290"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <g stroke={stroke} strokeLinecap="round">
        {/* Outer meridian */}
        <circle cx="210" cy="145" r="108" strokeWidth="1.15" strokeOpacity="0.85" />
        <circle
          cx="210"
          cy="145"
          r="98"
          strokeWidth="0.8"
          strokeOpacity="0.4"
          strokeDasharray="2 5"
        />
        {/* Tilted interlocking orbital rings */}
        <ellipse
          cx="210"
          cy="145"
          rx="142"
          ry="46"
          transform="rotate(-24 210 145)"
          strokeWidth="1.3"
        />
        <ellipse
          cx="210"
          cy="145"
          rx="142"
          ry="46"
          transform="rotate(24 210 145)"
          strokeWidth="1.3"
        />
        <ellipse
          cx="210"
          cy="145"
          rx="72"
          ry="114"
          transform="rotate(14 210 145)"
          strokeWidth="0.95"
          strokeDasharray="4 4"
          strokeOpacity="0.7"
        />
        <ellipse
          cx="210"
          cy="145"
          rx="52"
          ry="52"
          strokeWidth="1.2"
        />
        <ellipse
          cx="210"
          cy="145"
          rx="34"
          ry="18"
          transform="rotate(-18 210 145)"
          strokeWidth="0.95"
        />
        {/* Precision crosshairs */}
        <line x1="210" y1="16" x2="210" y2="274" strokeWidth="0.75" strokeOpacity="0.25" />
        <line x1="36" y1="145" x2="384" y2="145" strokeWidth="0.75" strokeOpacity="0.25" />
        {/* Orbital node joints */}
        <circle cx="96" cy="96" r="6" fill={bg} strokeWidth="1.25" />
        <circle cx="324" cy="194" r="6" fill={bg} strokeWidth="1.25" />
        <circle cx="308" cy="76" r="5" fill={bg} strokeWidth="1.25" />
        <circle cx="118" cy="204" r="5" fill={bg} strokeWidth="1.25" />
        <circle cx="210" cy="37" r="4" fill={bg} strokeWidth="1.2" />
      </g>
      <circle cx="210" cy="145" r="4.5" fill={accent} />
      <circle cx="308" cy="76" r="2.6" fill={accent} />
      <circle cx="144" cy="64" r="3.4" fill={accent} />
      <circle cx="352" cy="128" r="4" fill={accent} />
      <circle cx="268" cy="236" r="3.2" fill={accent} />
      <circle cx="72" cy="180" r="3" fill={accent} />
    </svg>
  )
}

/** Cohesive fine-line layered isometric prism & AST root structure. */
export function LayeredPrism({
  className = "",
  inverted = false,
}: IllustrationProps) {
  const stroke = inverted ? "var(--canvas-ink)" : "currentColor"
  const bg = inverted ? "var(--canvas-bg)" : "var(--editorial-paper)"
  const accent = inverted ? "var(--canvas-accent)" : "var(--editorial-accent)"

  return (
    <svg
      viewBox="0 0 420 270"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <g stroke={stroke} strokeLinejoin="round" strokeLinecap="round">
        {/* Stacked isometric structural planes */}
        {PRISM_LAYERS.map((idx) => {
          const y = 78 + idx * 24
          const spread = 128 - idx * 8
          const depth = 36 - idx * 2
          return (
            <polygon
              key={idx}
              points={`210,${y - depth} ${210 + spread},${y} 210,${y + depth} ${210 - spread},${y}`}
              fill={idx === 0 ? bg : "none"}
              strokeWidth={idx === 0 || idx === 5 ? "1.3" : "0.9"}
              strokeOpacity={idx === 0 ? "1" : 0.78 - idx * 0.08}
            />
          )
        })}
        {/* Vertical optical axis + branching AST rays */}
        <line x1="210" y1="22" x2="210" y2="246" strokeWidth="1" strokeDasharray="3 4" />
        <path d="M210 78 L116 140 L146 210" strokeWidth="1.15" />
        <path d="M210 78 L304 140 L274 210" strokeWidth="1.15" />
        <path d="M116 140 L210 174 L304 140" strokeWidth="0.95" strokeOpacity="0.65" />
        {/* Corner diamond */}
        <polygon
          points="210,16 232,42 210,68 188,42"
          fill={bg}
          strokeWidth="1.3"
        />
        <circle cx="116" cy="140" r="5" fill={bg} strokeWidth="1.25" />
        <circle cx="304" cy="140" r="5" fill={bg} strokeWidth="1.25" />
        <circle cx="146" cy="210" r="4.5" fill={bg} strokeWidth="1.2" />
        <circle cx="274" cy="210" r="4.5" fill={bg} strokeWidth="1.2" />
      </g>
      <circle cx="210" cy="42" r="4" fill={accent} />
      <circle cx="116" cy="140" r="2.2" fill={accent} />
      <circle cx="348" cy="84" r="3.6" fill={accent} />
      <circle cx="74" cy="96" r="3" fill={accent} />
      <circle cx="322" cy="218" r="3.8" fill={accent} />
      <circle cx="176" cy="242" r="2.8" fill={accent} />
    </svg>
  )
}
