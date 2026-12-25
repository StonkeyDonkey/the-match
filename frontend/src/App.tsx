import { useCallback, useEffect, useState } from 'react'
import { api, API_URL, loadSession, saveSession, type Session } from './api'
import { Face } from './components/Avatar'
import Icon, { type IconName } from './components/Icon'
import { Title } from './components/Mascot'
import Notify from './components/Notify'
import { Appearance, CardTiming } from './components/Settings'
import Sheet from './components/Sheet'
import Library from './screens/Library'
import { news, SEEN } from './hub'
import { dayOf } from './schedule'
import { connectPush, disconnectPush } from './push'
import Hub from './screens/Hub'
import Login from './screens/Login'
import Plan from './screens/Plan'
import Statistics from './screens/Statistics'
import Study from './screens/Study'
import Today from './screens/Today'
import { clearProgress, OWNER, StoreProvider, useStore, type StudyCard } from './store'

const TUTORIAL = 'https://drive.google.com/file/d/1CFi9rvnENpeQHZTxbFGLENowiWMyYu8I/view'

export default function App() {
  const [session, setSession] = useState<Session | null>(loadSession)
  const change = useCallback((s: Session | null) => { saveSession(s); setSession(s) }, [])
  const signedOut = useCallback(() => change(null), [change])
  const signIn = async (s: Session) => {
    const owner = localStorage.getItem(OWNER)
    if (owner && owner !== s.user) {
      if (!confirm('Someone else’s progress is still on this device. Anything of theirs that hasn’t synced will be lost. Continue?')) return
      await clearProgress()
    }
    localStorage.setItem(OWNER, s.user)
    change(s)
  }
  if (API_URL && !session) return <Login onLogin={signIn} />
  return <StoreProvider key={session?.token} session={session} onSignedOut={signedOut}><Shell onSignOut={signedOut} /></StoreProvider>
}

type Tab = 'today' | 'plan' | 'hub' | 'library' | 'statistics' // the last one opens from Today
const TABS: [Tab, string, IconName][] = [['today', 'Today', 'today'], ['plan', 'Plan', 'plan'], ['hub', 'Hub', 'hub'], ['library', 'Library', 'library']]

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const { loaded, toast, session, plans, outline, version, synced, recordPlan, syncNow } = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [deck, setDeck] = useState<string>()
  const [studying, setStudying] = useState<boolean | StudyCard[]>(false) // a list means extra practice
  const [account, setAccount] = useState(false)
  const go = (t: Tab, d?: string) => { setTab(t); setDeck(d); scrollTo(0, 0) }

  // Topics left to read today, for the evening reminder.
  const [today, setToday] = useState(() => dayOf(Date.now()))
  useEffect(() => {
    const look = () => setToday(dayOf(Date.now())), t = setInterval(look, 60_000)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look) }
  }, [])
  useEffect(() => {
    if (!session || !outline || !synced) return
    const blocks = plans.blocks(session.user, outline.blocks, today), before = plans.get(session.user, 'due:' + today)
    const left = blocks.flatMap((b) => b.items).filter((i) => !i.done && i.day <= today).length
    if (before ? before[0] !== left : blocks.length) { recordPlan([['due:' + today, [left]]]); syncNow() }
  }, [session, outline, synced, plans, version, today])

  useEffect(() => { if (session) connectPush(session.token).catch(() => {}) }, [session])
  // Counted for the tab's badge; looking at the hub marks everything as seen on this device.
  const latest = session && outline ? news(plans, outline.people.map((p) => p.id), session.user, Number(localStorage.getItem(SEEN))) : []
  useEffect(() => { if (tab === 'hub' && latest.length) localStorage.setItem(SEEN, String(Math.max(...latest.map((e) => e[0])))) }, [tab, version])

  if (!loaded) return null
  return (
    <div className="app">
      <main inert={!!studying}>
        {!studying && (tab === 'today' ? <Today onStudy={(practice) => setStudying(practice || true)} onLibrary={(d) => go('library', d)} onPlan={() => go('plan')} onStatistics={() => go('statistics')} onAccount={() => setAccount(true)} /> : tab === 'statistics' ? <Statistics onBack={() => go('today')} /> : tab === 'plan' ? <Plan /> : tab === 'hub' ? <Hub /> : <Library open={deck} onOpen={(d) => { setDeck(d); scrollTo(0, 0) }} />)}
      </main>
      <nav className="tabs" inert={!!studying}>
        <Title width={150} />
        {TABS.map(([id, name, icon]) => <button key={id} className={tab === id || (id === 'today' && tab === 'statistics') ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}><Icon name={icon} /><span>{name}</span>{id === 'hub' && tab !== 'hub' && latest.length > 0 && <b className="badge" aria-label={`${latest.length} new`}>{Math.min(latest.length, 99)}</b>}</button>)}
        <button className="me" onClick={() => setAccount(true)}><Face user={session?.user} size={38} /><span>{session?.name || 'Account'}<small>Settings</small></span></button>
      </nav>
      {studying && <Study practice={studying === true ? undefined : studying} onClose={() => setStudying(false)} />}
      {account && <Account onClose={() => setAccount(false)} onSignOut={onSignOut} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function Account({ onClose, onSignOut }: { onClose: () => void; onSignOut: () => void }) {
  const { session, unsent, syncNow, syncProblem } = useStore()
  const [busy, setBusy] = useState(false)
  if (!API_URL || !session) return (
    <Sheet title="Your progress" onClose={onClose}><p className="muted">Progress is saved on this device only for now. Signing in and syncing between your phone and laptop start once the server is set up.</p></Sheet>
  )
  // Only offered once the server has everything, because this clears progress from the device.
  const signOut = async () => {
    setBusy(true)
    await disconnectPush(session.token)
    api.logout(session.token).catch(() => {})
    await clearProgress()
    onSignOut()
  }
  return (
    <Sheet title={session.name} onClose={onClose}>
      <p className="muted">{unsent ? `${unsent} ${unsent === 1 ? 'change hasn’t' : 'changes haven’t'} synced yet. ` : 'Everything is synced. '}{syncProblem === 'offline' ? 'You’re offline.' : ''}</p>
      <Notify />
      <CardTiming />
      <Appearance />
      <h3>Help</h3>
      <a className="button soft wide" href={TUTORIAL} target="_blank" rel="noreferrer">Watch the tutorial</a>
      <h3>Account</h3>
      <button className="button soft wide" onClick={() => syncNow()}>Sync now</button>
      <button className="button soft wide" disabled={busy || unsent > 0} onClick={signOut}>Sign out</button>
      {unsent > 0 && <p className="muted small">You can sign out once everything is synced.</p>}
    </Sheet>
  )
}
