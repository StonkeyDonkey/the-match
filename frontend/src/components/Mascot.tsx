/** Matchy: the Match Day letter. Same outlined, blushing style as the avatars. */
export type Mood = 'happy' | 'cheer' | 'sleepy'
const LINE = '#1c2f5c'

export default function Mascot({ mood = 'happy', size = 120 }: { mood?: Mood; size?: number }) {
  const s = { stroke: LINE, strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const
  return (
    <svg className={'mascot ' + mood} width={size} height={size * 0.92} viewBox="0 0 150 138" aria-hidden="true">
      <g {...s} className="limbs">
        <path d="M60 116v13m30-13v13" />
        <path d="M60 130h-8m38 0h8" strokeWidth="5" />
        {mood === 'cheer' ? <path d="M27 66C17 58 13 48 12 36M123 66c10-8 14-18 15-30" /> : <path d="M27 76c-9 4-13 11-13 20M123 76c9 4 13 11 13 20" />}
      </g>
      <rect x="26" y="34" width="98" height="82" rx="17" fill="#fff" stroke={LINE} strokeWidth="3.2" />
      <path d="M30 108l27-24M120 108 93 84" {...s} stroke="#c9dafc" />
      <path d="M29 44c2-6 7-10 14-10h64c7 0 12 4 14 10L84 73c-5 4-13 4-18 0Z" fill="#cfe0ff" stroke={LINE} strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M75 79c-9-6-14-11-14-17 0-5 4-8 8-8 3 0 5 2 6 4 1-2 3-4 6-4 4 0 8 3 8 8 0 6-5 11-14 17Z" fill="#3b7bf6" stroke={LINE} strokeWidth="2.6" strokeLinejoin="round" />
      <ellipse cx="45" cy="98" rx="6.5" ry="4" fill="#ff9fb0" opacity=".65" /><ellipse cx="105" cy="98" rx="6.5" ry="4" fill="#ff9fb0" opacity=".65" />
      {mood === 'happy' ? [56, 94].map((x) => <g key={x}><ellipse cx={x} cy="90" rx="4.6" ry="5.6" fill={LINE} /><circle cx={x + 1.6} cy="87.8" r="1.8" fill="#fff" /></g>)
        : <path d={mood === 'cheer' ? 'M50 92c2-5 9-5 11 0M89 92c2-5 9-5 11 0' : 'M50 89c2 5 9 5 11 0M89 89c2 5 9 5 11 0'} {...s} />}
      {mood === 'cheer' ? <path d="M67 95h16c0 7-3 11-8 11s-8-4-8-11Z" fill="#ff7d92" stroke={LINE} strokeWidth="2.6" strokeLinejoin="round" />
        : mood === 'happy' ? <path d="M69 97c2 5 10 5 12 0" {...s} strokeWidth="2.8" /> : <ellipse cx="75" cy="99" rx="3.2" ry="3.8" fill={LINE} />}
      {mood === 'cheer' && <g strokeWidth="4" strokeLinecap="round"><path d="M42 18l-4-8" stroke="#ffc94d" /><path d="M75 20V8" stroke="#ff8fa3" /><path d="M108 18l4-8" stroke="#8fd0ff" /><circle cx="58" cy="10" r="2.5" fill="#8fd0ff" /><circle cx="93" cy="9" r="2.5" fill="#ffc94d" /></g>}
      {mood === 'sleepy' && <g {...s} className="limbs" strokeWidth="2.8"><path d="M118 20h9l-9 10h9" /><path d="M134 6h7l-7 8h7" /></g>}
    </svg>
  )
}
