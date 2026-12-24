/** Matchy: the Match Day letter, folded into an M. The app icon (public/icons/icon.svg) is the same drawing. */
export type Mood = 'happy' | 'cheer' | 'sleepy'
const LINE = '#1c2f5c'

export default function Mascot({ mood = 'happy', size = 120 }: { mood?: Mood; size?: number }) {
  const s = { stroke: LINE, strokeWidth: 14, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const
  return (
    <svg className={'mascot ' + mood} width={size} height={size * 0.92} viewBox="-20 0 552 508" aria-hidden="true">
      <path {...s} className="limbs" d={mood === 'cheer' ? 'M76 240C36 214 18 176 14 128M436 240c40-26 58-64 62-112' : 'M76 262c-36 14-52 42-54 78M436 262c36 14 52 42 54 78'} />
      <path d="M72 176C72 128 116 106 154 132l86 60c10 7 22 7 32 0l86-60c38-26 82-4 82 44v210c0 30-22 52-52 52s-52-22-52-52v-2c0-10-8-16-18-16H194c-10 0-18 6-18 16v2c0 30-22 52-52 52s-52-22-52-52Z" fill="#fff" stroke={LINE} strokeWidth="16" strokeLinejoin="round" />
      <path d="M84 403h80c-6 16-21 26-40 26s-34-10-40-26Zm264 0h80c-6 16-21 26-40 26s-34-10-40-26Z" fill="#dbe7ff" />
      <path d="M72 200v-24C72 128 116 106 154 132l86 60c10 7 22 7 32 0l86-60c38-26 82-4 82 44v24L282 290q-26 15-52 0Z" fill="#cfe0ff" stroke={LINE} strokeWidth="14" strokeLinejoin="round" />
      <path d="M256 175c-32-22-50-40-50-62 0-18 12-28 26-28 11 0 20 6 24 15 4-9 13-15 24-15 14 0 26 10 26 28 0 22-18 40-50 62Z" fill="#ff6f8b" stroke={LINE} strokeWidth="12" strokeLinejoin="round" />
      <path d="M223 113c0-7 5-12 10-12" {...s} stroke="#fff" strokeWidth="9" opacity=".85" />
      <g fill="#ff9fb0" opacity=".75"><ellipse cx="134" cy="342" rx="23" ry="14" /><ellipse cx="378" cy="342" rx="23" ry="14" /></g>
      {mood === 'happy' ? [190, 322].map((x) => <g key={x}><ellipse cx={x} cy="318" rx="16" ry="20" fill={LINE} /><circle cx={x + 6} cy="310.5" r="6.6" fill="#fff" /><circle cx={x - 5} cy="325.5" r="3" fill="#fff" /></g>)
        : <path d={mood === 'cheer' ? 'M172 324c5-18 31-18 36 0M304 324c5-18 31-18 36 0' : 'M172 314c5 17 31 17 36 0M304 314c5 17 31 17 36 0'} {...s} strokeWidth="12" />}
      {mood === 'sleepy' ? <ellipse cx="256" cy="336" rx="10" ry="12" fill={LINE} /> : <path d="M237 326q19 5 38 0 -3 27-19 27t-19-27Z" fill="#ff7d92" stroke={LINE} strokeWidth="9" strokeLinejoin="round" />}
      {mood === 'cheer' && <g strokeWidth="15" strokeLinecap="round"><path d="M128 72l-14-28" stroke="#ffc94d" /><path d="M256 48V14" stroke="#ff8fa3" /><path d="M384 72l14-28" stroke="#8fd0ff" /><circle cx="186" cy="38" r="9" fill="#8fd0ff" /><circle cx="326" cy="38" r="9" fill="#ffc94d" /></g>}
      {mood === 'sleepy' && <path {...s} className="limbs" d="M424 52h34l-34 38h34M488 6h26l-26 30h26" strokeWidth="12" />}
    </svg>
  )
}
