import { useId } from 'react'
import type { Space } from './domain'

type Place = Pick<Space, 'zone' | 'capacity'> & Partial<Pick<Space, 'features'>>
type Props = { space: Place; compact?: boolean }

/** A live seating diagram with one chair for each person allowed in this room. */
export function SpaceArt({ space, compact = false }: Props) {
  const id = useId()
  const paint = (name: string) => 'url(#' + id + name + ')'
  const className = compact ? 'place-art' : 'space-art'
  const size = compact ? { width: 155, height: 90 } : { width: 340, height: 166 }
  if (space.zone !== 'M') {
    return <img {...size} className={className} alt="" src={'/places/' + space.zone + '.svg'} />
  }
  const showScreen = space.features?.includes('display') ?? false
  return (
    <svg
      {...size}
      className={className}
      viewBox="0 0 340 166"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={id + 'wall'} x2="0" y2="1">
          <stop stopColor="#e1eae4" />
          <stop offset="1" stopColor="#f4f3e9" />
        </linearGradient>
        <linearGradient id={id + 'glass'} x2=".25" y2="1">
          <stop stopColor="#b5d5df" />
          <stop offset="1" stopColor="#edf7f4" />
        </linearGradient>
        <linearGradient id={id + 'oak'} x2=".4" y2="1">
          <stop stopColor="#f8e7cd" />
          <stop offset="1" stopColor="#e3c098" />
        </linearGradient>
        <linearGradient id={id + 'chair'} x2="0" y2="1">
          <stop stopColor="#456b5c" />
          <stop offset="1" stopColor="#214538" />
        </linearGradient>
      </defs>
      <rect width="340" height="166" fill={paint('wall')} />
      <path d="M0 0H52V128H0ZM288 0H340V128H288Z" fill={paint('glass')} />
      <path d="M21 0V128M319 0V128M0 84H52M288 84H340" stroke="#f9fcf5" strokeWidth="4" />
      <path d="M53 0V128M287 0V128" stroke="#cfdcd1" strokeWidth="3" />
      <path d="M0 126H340V166H0Z" fill="#d6dfd6" />
      <ellipse cx="170" cy="153" rx="134" ry="11" fill="#617369" opacity=".13" />
      {showScreen ? (
        <g className="room-screen">
          <rect x="110" y="17" width="120" height="65" rx="5" fill="#293d35" />
          <rect x="114" y="21" width="112" height="57" fill="#96c4ba" />
          <circle cx="193" cy="38" r="10" fill="#f7efc5" />
          <path d="M114 66Q149 31 186 62T226 52V78H114Z" fill="#507966" />
          <path d="M114 60Q143 51 173 70L190 78H114Z" fill="#78a184" />
        </g>
      ) : (
        <g>
          <rect x="140" y="22" width="60" height="53" rx="3" fill="#e0d0b4" />
          <rect x="144" y="26" width="52" height="45" rx="1" fill="#fbf9ee" />
          <circle cx="177" cy="44" r="11" fill="#e4ad69" />
          <path d="M151 60Q166 37 183 60Z" fill="#588470" />
        </g>
      )}
      {[-1, 1].map((side) => {
        const count = side === -1 ? Math.ceil(space.capacity / 2) : Math.floor(space.capacity / 2)
        return Array.from({ length: count }, (_, i) => {
          const rank = i + (3 - count) * 0.5
          const x = side === -1 ? 88 - 26 * rank : 217 + 26 * rank
          const y = 82 + 17 * rank
          return (
            <g key={side + '-' + i} className="room-chair" transform={`translate(${x} ${y})`}>
              <rect x="5" y="31" width="25" height="31" rx="4" fill="#4c645a" />
              <rect width="35" height="46" rx="10" fill={paint('chair')} />
              <path d="M6 7Q17 4 29 7" fill="none" stroke="#739382" strokeWidth="2" strokeLinecap="round" />
              <rect y="36" width="35" height="7" rx="3.5" fill="#648677" />
            </g>
          )
        })
      })}
      <path d="M110 117H230V166H110Z" fill="#c9ac8a" />
      <path d="M115 96H225L272 154V162H68V154Z" fill="#ba976d" />
      <path d="M115 96H225L272 154H68Z" fill={paint('oak')} />
      <ellipse cx="170" cy="117" rx="12" ry="5" fill="#738579" />
      <ellipse cx="170" cy="115" rx="11" ry="4" fill="#485e51" />
      <g transform="translate(36 111) scale(.86)">
        <path d="M-13 -24H13L10 1H-10Z" fill="#fffaf0" />
        <path d="M0 -24Q-6 -58 4 -70" fill="none" stroke="#507858" strokeWidth="3" />
        {[-42, 22, 56, -12].map((angle, i) => (
          <ellipse
            key={angle}
            cx="0"
            cy={-47 - i * 4}
            rx="7"
            ry={21 - i}
            transform={`rotate(${angle} 0 -29)`}
            fill={i % 2 ? '#7ba280' : '#538461'}
          />
        ))}
      </g>
    </svg>
  )
}
