/** Simple ingredient icons drawn in code (no image assets). 32×32 viewBox. */
import type { IngredientId } from '../game/ingredients'

const C = {
  crust: '#c57a3a',
  crumb: '#f5d9a0',
  sauce: '#d8892f',
  egg: '#ffd24a',
  eggEdge: '#e9a92c',
  corn: '#f4c534',
  cheese: '#ffc94a',
  ham: '#ee9e9a',
  hamEdge: '#f8cdc8',
  cabbage: '#b6dd84',
  white: '#fdf8ec',
  yolk: '#ffb62e',
  bacon: '#d9665f',
  fat: '#fbe7d6',
  hash: '#dca44a',
  hashEdge: '#b06b22',
  cabbageLight: '#e6f4c8',
  line: '#5b3a22',
}

export function IngredientIcon({ id, size = 28 }: { id: IngredientId; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      {ICON[id]}
    </svg>
  )
}

const ICON: Record<IngredientId, React.ReactNode> = {
  bread: (
    <>
      <rect x="6" y="6.5" width="20" height="19.5" rx="3.6" fill={C.crust} />
      <rect x="8.2" y="8.7" width="15.6" height="15.1" rx="2.2" fill={C.crumb} />
    </>
  ),
  sauce: (
    <>
      <rect x="11" y="9" width="10" height="17" rx="3" fill={C.sauce} />
      <path d="M14 9V6h4v3z" fill="#7fd1b9" />
      <rect x="13" y="14" width="6" height="6" rx="1" fill="#fff3d6" />
    </>
  ),
  egg: (
    <>
      <rect x="6" y="8" width="20" height="16" rx="4" fill={C.egg} stroke={C.eggEdge} strokeWidth="2" />
      <path d="M10 13c3-2 5 2 8 0s4-1 4 1" stroke="#fff3c4" strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  corn: (
    <>
      {[
        [10, 12], [16, 10], [22, 12], [12, 18], [18, 17], [23, 20], [9, 23], [15, 23], [20, 25],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill={C.corn} stroke="#d9a520" strokeWidth="1" />
      ))}
    </>
  ),
  cheese: (
    <>
      <path d="M5 10h22v14H5z" fill={C.cheese} />
      <path d="M5 24l4-4 4 4z" fill={C.cheese} />
      <circle cx="12" cy="15" r="2" fill="#f0ad2e" />
      <circle cx="21" cy="19" r="1.6" fill="#f0ad2e" />
    </>
  ),
  ham: (
    <>
      <circle cx="16" cy="16" r="11" fill={C.hamEdge} />
      <circle cx="16" cy="16" r="9" fill={C.ham} />
      <path d="M11 13c2 1 3 0 5 1m-2 5c2-1 4 0 6-1" stroke="#f8cdc8" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </>
  ),
  cabbage: (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={`M${6 + i * 1.5} ${10 + i * 2.6}q8 ${i % 2 ? -3 : 3} 18 ${i % 2 ? 1 : -1}`}
          stroke={i % 2 ? C.cabbageLight : C.cabbage}
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
      ))}
    </>
  ),
  friedEgg: (
    <>
      <path d="M5 17c0-6 5-10 11-10 5 0 7 3 10 4s2 8-1 11-7 4-11 4-9-3-9-9z" fill={C.white} stroke="#e5dcc6" strokeWidth="1.2" />
      <circle cx="17" cy="16" r="5" fill={C.yolk} />
      <circle cx="15.5" cy="14.5" r="1.4" fill="#ffe08a" />
    </>
  ),
  bacon: (
    <>
      {[0, 1].map((k) => (
        <g key={k} transform={`translate(0 ${k * 9})`}>
          <path d="M4 10q4-4 8 0t8 0 8 0v5q-4-4-8 0t-8 0-8 0z" fill={C.bacon} />
          <path d="M4 12q4-4 8 0t8 0 8 0v1.4q-4-4-8 0t-8 0-8 0z" fill={C.fat} />
        </g>
      ))}
    </>
  ),
  hashbrown: (
    <>
      <rect x="4" y="9" width="24" height="15" rx="7" fill={C.hash} stroke={C.hashEdge} strokeWidth="1.6" />
      {[
        [10, 14], [15, 17], [20, 13], [22, 18], [12, 19],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y}l3 -1`} stroke="#f3cf7d" strokeWidth="1.4" strokeLinecap="round" />
      ))}
    </>
  ),
}
