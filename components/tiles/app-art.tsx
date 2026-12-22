import type { AppId } from "@/lib/apps/registry"

/** A slice of the wheel between two angles, in a 200×200 box. */
function slice(index: number, count: number) {
  const point = (turn: number) => {
    const angle = turn * 2 * Math.PI - Math.PI / 2
    return `${(100 + 96 * Math.cos(angle)).toFixed(2)} ${(100 + 96 * Math.sin(angle)).toFixed(2)}`
  }
  return `M100 100 L${point(index / count)} A96 96 0 0 1 ${point((index + 1) / count)} Z`
}

const WHEEL_FILLS = ["hsl(var(--art-mid))", "hsl(var(--deep))", "hsl(var(--art-pale))"]

function Wheel() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
      <g className="art-wheel">
        <circle cx="100" cy="100" r="100" fill="hsl(var(--deep))" />
        {Array.from({ length: 9 }, (_, index) => (
          <path key={index} d={slice(index, 9)} fill={WHEEL_FILLS[index % 3]} />
        ))}
        <circle
          cx="100"
          cy="100"
          r="17"
          fill="hsl(var(--primary))"
          stroke="hsl(var(--deep))"
          strokeWidth="6"
        />
      </g>
      <path d="M87 -12 H113 L100 20 Z" fill="hsl(var(--primary-foreground))" />
    </svg>
  )
}

function Present() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
      <rect x="24" y="88" width="152" height="112" rx="8" fill="hsl(var(--art-mid))" />
      <rect x="86" y="88" width="28" height="112" fill="hsl(var(--primary))" />
      <g className="art-lid">
        <path
          d="M100 52 C70 8 34 22 52 44 C62 55 84 53 100 52 C116 53 138 55 148 44 C166 22 130 8 100 52 Z"
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="13"
          strokeLinejoin="round"
        />
        <rect x="12" y="52" width="176" height="38" rx="8" fill="hsl(var(--art-pale))" />
        <rect x="84" y="52" width="32" height="38" fill="hsl(var(--primary))" />
      </g>
    </svg>
  )
}

function SearchBox() {
  return (
    <div className="flex h-14 w-full items-center gap-3 rounded-xl bg-card px-4 text-lg text-card-foreground sm:h-16 sm:text-xl">
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="3">
        <circle cx="10" cy="10" r="6.5" />
        <path d="M15 15 L22 22" strokeLinecap="round" />
      </svg>
      <span className="whitespace-nowrap">
        how to tie a tie
        <span className="art-caret ml-0.5 inline-block h-[1.1em] w-[3px] translate-y-[0.2em] bg-primary" />
      </span>
    </div>
  )
}

/** Ten spots, nine taken. The last one fills in on hover. */
function Spots() {
  return (
    <svg viewBox="0 0 304 118" className="h-full w-full overflow-visible">
      {Array.from({ length: 10 }, (_, index) => (
        <g
          key={index}
          transform={`translate(${(index % 5) * 62} ${Math.floor(index / 5) * 62})`}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {index === 9 && (
            <rect
              x="2"
              y="2"
              width="52"
              height="52"
              rx="12"
              stroke="hsl(var(--input))"
              strokeWidth="4"
              strokeDasharray="9 9"
            />
          )}
          <g className={index === 9 ? "art-spot" : undefined}>
            <rect width="56" height="56" rx="14" fill="hsl(var(--primary))" />
            <path d="M15 30 L25 40 L42 18" stroke="hsl(var(--primary-foreground))" strokeWidth="8" />
          </g>
        </g>
      ))}
    </svg>
  )
}

const ART: Record<AppId, { Art: () => React.ReactNode; tile: string; masthead: string }> = {
  "next-watch": {
    Art: Wheel,
    tile: "-bottom-16 -right-10 h-60 w-60 sm:h-72 sm:w-72",
    masthead: "-bottom-28 right-6 h-64 w-64",
  },
  "secret-santa": {
    Art: Present,
    tile: "-bottom-3 right-8 h-44 w-44 sm:h-52 sm:w-52",
    masthead: "-bottom-10 right-14 h-44 w-44",
  },
  "whos-in": {
    Art: Spots,
    tile: "bottom-9 left-7 w-[17.5rem] sm:left-9 sm:w-[22rem]",
    masthead: "bottom-10 right-10 w-72",
  },
  lmgtfy: {
    Art: SearchBox,
    tile: "bottom-10 left-7 right-[-2rem] sm:left-9",
    masthead: "bottom-10 right-[-1.5rem] w-80",
  },
}

/** The drawing on an app's tile. `masthead` is the shorter crop used at the top of the app's page. */
export function AppArt({ appId, crop }: { appId: AppId; crop: "tile" | "masthead" }) {
  const { Art, ...position } = ART[appId]
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute ${position[crop]}`}>
      <Art />
    </div>
  )
}
