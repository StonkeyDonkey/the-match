import Mascot from './Mascot'

// <person id>-<mood>.svg, 200 x 240. A person without a drawing yet gets Matchy.
const files = import.meta.glob('../assets/avatars/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
type Mood = 'happy' | 'excited' | 'tired'

export const hasAvatar = (user?: string) => !!files[`../assets/avatars/${user}-happy.svg`]
export const avatarUrl = (user: string, mood: Mood = 'happy') => files[`../assets/avatars/${user}-${mood}.svg`]

/** A round portrait: just the face. */
export function Face({ user, size = 44 }: { user?: string; size?: number }) {
  return (
    <span className="face" style={{ width: size, height: size }} aria-hidden="true">
      {user && hasAvatar(user) ? <img src={avatarUrl(user)} alt="" /> : <Mascot size={size * 0.8} />}
    </span>
  )
}

/** Head and shoulders, or Matchy. */
export function Buddy({ user, mood = 'happy', size = 120 }: { user?: string; mood?: Mood; size?: number }) {
  return user && hasAvatar(user) ? <img className="buddy" src={avatarUrl(user, mood)} width={size} height={size * 1.2} alt="" /> : <Mascot mood={mood === 'excited' ? 'cheer' : mood === 'tired' ? 'sleepy' : 'happy'} size={size} />
}
