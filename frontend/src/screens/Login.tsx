import { useEffect, useState } from 'react'
import { api, type Person, type Session } from '../api'
import { Face } from '../components/Avatar'
import Mascot from '../components/Mascot'
import Icon from '../components/Icon'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']
const PROBLEMS: Record<string, string> = {
  no_pin: 'Open your invite link first to choose a PIN.', used_invite: 'This invite was already used. Sign in with your PIN, or ask for a new link.',
  wrong_pin: 'That PIN isn’t right.', locked: 'Too many tries. Wait 15 minutes.',
  not_configured: 'The server isn’t set up yet.', offline: 'Can’t connect. Check your internet.',
}
const explain = (e: unknown) => PROBLEMS[(e as Error).message] || 'Something went wrong. Try again.'

export default function Login({ onLogin }: { onLogin: (s: Session) => Promise<void> }) {
  const [people, setPeople] = useState<Person[]>([])
  const [who, setWho] = useState<Person | null>(null)
  const [pin, setPin] = useState('')
  const [invite] = useState(() => /^#join=(\d)-(\w+)$/.exec(location.hash)) // #join=<person>-<code>
  const [joining, setJoining] = useState(!!invite)
  const [first, setFirst] = useState('') // a new PIN is typed twice
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => { setError(''); api.names().then((list) => { setPeople(list); if (invite) setWho(list.find((p) => p.id === invite[1]) || null) }, (e) => setError(explain(e))) }
  useEffect(load, [])

  async function submit() {
    if (!who || pin.length < 4 || busy) return
    if (joining && !first) { setFirst(pin); setPin(''); setError(''); return }
    if (joining && first !== pin) { setFirst(''); setPin(''); setError('Those didn’t match. Choose a PIN again.'); return }
    setBusy(true); setError('')
    try {
      const { token } = joining ? await api.join(who.id, invite![2], pin) : await api.login(who.id, pin)
      if (joining) history.replaceState(null, '', location.pathname)
      await onLogin({ token, user: who.id, name: who.name })
    } catch (e) {
      setError(explain(e)); setFirst('')
      if ((e as Error).message === 'used_invite') setJoining(false)
    }
    setPin(''); setBusy(false)
  }
  function press(k: string) {
    if (k === 'del') setPin((p) => p.slice(0, -1))
    else if (k === 'ok') submit()
    else setPin((p) => (p.length < 6 ? p + k : p))
  }
  useEffect(() => {
    if (!who) return
    const key = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter') { e.preventDefault(); press('ok') } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  if (!who) return (
    <main className="login">
      <Mascot size={150} />
      <h1>The Match</h1>
      <p className="muted">Who’s studying?</p>
      <div className="who">{people.map((p) => <button key={p.id} onClick={() => setWho(p)}><Face user={p.id} size={76} />{p.name}</button>)}</div>
      {error ? <><p className="error" role="alert">{error}</p><button className="link" onClick={load}>Try again</button></> : !people.length && <p className="muted">Connecting…</p>}
    </main>
  )
  return (
    <main className="login">
      <Face user={who.id} size={92} />
      <h2>{!joining ? `Hi ${who.name}!` : first ? 'Once more' : `Welcome, ${who.name}!`}</h2>
      <p className="muted">{!joining ? 'Enter your PIN' : first ? 'Type the same PIN again' : 'Choose a PIN of 4 to 6 digits, just for you'}</p>
      <div className="pin-dots" role="img" aria-label={`${pin.length} digits entered`}>{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}</div>
      <p className="error" role="alert">{error}</p>
      <div className="keypad">
        {KEYS.map((k) => (
          <button key={k} className={k === 'ok' ? 'key ok' : 'key'} disabled={busy || (k === 'ok' && pin.length < 4)} onClick={() => press(k)} aria-label={k === 'del' ? 'Delete' : k === 'ok' ? 'Sign in' : k}>
            {k === 'del' ? <Icon name="back" /> : k === 'ok' ? <Icon name="check" size={28} /> : k}
          </button>
        ))}
      </div>
      <button className="link" onClick={() => { setWho(null); setPin(''); setError(''); setJoining(false); setFirst('') }}>Not {who.name}?</button>
    </main>
  )
}
