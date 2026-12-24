export type Mood = 'happy' | 'cheer' | 'sleepy'
const LINE = '#1c2f5c'
const s = { stroke: LINE, strokeWidth: 14, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const

/** The M with its face, on a 512 grid. The app icon (public/icons/icon.svg) is the same drawing. */
function Letter({ mood = 'happy' }: { mood?: Mood }) {
  return (
    <>
      <path d="M146 236H366V380q0 16-16 16H162q-16 0-16-16Z" fill="#c3d8ff" stroke={LINE} strokeWidth="16" strokeLinejoin="round" />
      <g fill="#ff9fb0" opacity=".9"><ellipse cx="173" cy="358" rx="17" ry="11" /><ellipse cx="339" cy="358" rx="17" ry="11" /></g>
      <path d="M72 172C72 126 114 104 151 129l88 60c10 7 24 7 34 0l88-60C398 104 440 126 440 172V409a37 37 0 0 1-74 0V244L279 293q-23 14-46 0L146 244V409a37 37 0 0 1-74 0Z" fill="#fff" stroke={LINE} strokeWidth="16" strokeLinejoin="round" />
      <path d="M256 175c-32-22-50-40-50-62 0-18 12-28 26-28 11 0 20 6 24 15 4-9 13-15 24-15 14 0 26 10 26 28 0 22-18 40-50 62Z" fill="#ff6f8b" stroke={LINE} strokeWidth="12" strokeLinejoin="round" />
      <path d="M223 113c0-7 5-12 10-12" {...s} stroke="#fff" strokeWidth="9" opacity=".85" />
      {mood === 'happy' ? [204, 308].map((x) => <g key={x}><ellipse cx={x} cy="332" rx="16" ry="20" fill={LINE} /><circle cx={x + 6} cy="324.5" r="6.6" fill="#fff" /><circle cx={x - 5} cy="339.5" r="3" fill="#fff" /></g>)
        : <path d={mood === 'cheer' ? 'M187 338c5-17 29-17 34 0M291 338c5-17 29-17 34 0' : 'M187 328c5 16 29 16 34 0M291 328c5 16 29 16 34 0'} {...s} strokeWidth="12" />}
      {mood === 'sleepy' ? <ellipse cx="256" cy="353" rx="10" ry="12" fill={LINE} /> : <path d="M237 341q19 5 38 0-3 27-19 27t-19-27Z" fill="#ff7d92" stroke={LINE} strokeWidth="9" strokeLinejoin="round" />}
    </>
  )
}

/** Matchy: the Match Day letter, folded into an M. */
export default function Mascot({ mood = 'happy', size = 120 }: { mood?: Mood; size?: number }) {
  return (
    <svg className={'mascot ' + mood} width={size} height={size * 0.92} viewBox="-20 0 552 508" aria-hidden="true">
      <path {...s} className="limbs" d={mood === 'cheer' ? 'M68 240C32 214 14 176 10 128M444 240c36-26 54-64 58-112' : 'M68 262c-34 14-48 42-50 78M444 262c34 14 48 42 50 78'} />
      <Letter mood={mood} />
      {mood === 'cheer' && <g strokeWidth="15" strokeLinecap="round"><path d="M128 72l-14-28" stroke="#ffc94d" /><path d="M256 48V14" stroke="#ff8fa3" /><path d="M384 72l14-28" stroke="#8fd0ff" /><circle cx="186" cy="38" r="9" fill="#8fd0ff" /><circle cx="326" cy="38" r="9" fill="#ffc94d" /></g>}
      {mood === 'sleepy' && <path {...s} className="limbs" d="M424 52h34l-34 38h34M488 6h26l-26 30h26" strokeWidth="12" />}
    </svg>
  )
}

/** "The Match" with Matchy as the M; the other letters are strokes in the same rounded shape. */
export function Title({ width }: { width: number }) {
  return (
    <svg className="title" width={width} height={width * 0.1875} viewBox="-765 73 2096 393" role="img" aria-label="The Match">
      <path d="M-732 137h190M-637 137V421M-466 128V421M-466 334c0-60 30-96 76-96s74 32 74 88V421M-222 334h164c0-58-32-96-80-96s-86 40-86 92 36 91 90 91c28 0 50-8 68-26M676 238V421M676 330a88 91 0 1 1-176 0a88 91 0 1 1 176 0ZM794 160V348c0 50 24 73 62 73h10M748 238h112M1082 270C1060 249 1038 238 1012 238c-50 0-88 40-88 92s38 91 88 91c26 0 48-11 70-32M1164 128V421M1164 334c0-60 30-96 76-96s58 32 58 88V421" fill="none" stroke="currentColor" strokeWidth="62" strokeLinecap="round" strokeLinejoin="round" />
      <Letter />
    </svg>
  )
}
