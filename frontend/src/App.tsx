import { useCallback, useState } from 'react'
import { api, API_URL, loadSession, saveSession, type Session } from './api'
import Icon, { type IconName } from './components/Icon'
import Sheet from './components/Sheet'
import Library from './screens/Library'
import Login from './screens/Login'
import Plan from './screens/Plan'
import Study from './screens/Study'
import Today from './screens/Today'
import { clearProgress, OWNER, StoreProvider, useStore, type StudyCard } from './store'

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

type Tab = 'today' | 'plan' | 'library'
const TABS: [Tab, string, IconName][] = [['today', 'Today', 'today'], ['plan', 'Plan', 'plan'], ['library', 'Library', 'library']]

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const { loaded, toast } = useStore()
  const [tab, setTab] = useState<Tab>('today')
  const [deck, setDeck] = useState<string>()
  const [studying, setStudying] = useState<boolean | StudyCard[]>(false) // a list means extra practice
  const [account, setAccount] = useState(false)
  const go = (t: Tab, d?: string) => { setTab(t); setDeck(d); scrollTo(0, 0) }

  if (!loaded) return null
  return (
    <div className="app">
      <main inert={!!studying}>
        {!studying && (tab === 'today' ? <Today onStudy={(practice) => setStudying(practice || true)} onLibrary={(d) => go('library', d)} onPlan={() => go('plan')} onAccount={() => setAccount(true)} /> : tab === 'plan' ? <Plan /> : <Library open={deck} onOpen={(d) => { setDeck(d); scrollTo(0, 0) }} />)}
      </main>
      <nav className="tabs" inert={!!studying}>
        {TABS.map(([id, name, icon]) => <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}><Icon name={icon} /><span>{name}</span></button>)}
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
    api.logout(session.token).catch(() => {})
    await clearProgress()
    onSignOut()
  }
  return (
    <Sheet title={session.name} onClose={onClose}>
      <p className="muted">{unsent ? `${unsent} ${unsent === 1 ? 'change hasn’t' : 'changes haven’t'} synced yet. ` : 'Everything is synced. '}{syncProblem === 'offline' ? 'You’re offline.' : ''}</p>
      <button className="button soft wide" onClick={() => syncNow()}>Sync now</button>
      <button className="button soft wide" disabled={busy || unsent > 0} onClick={signOut}>Sign out</button>
      {unsent > 0 && <p className="muted small">You can sign out once everything is synced.</p>}
    </Sheet>
  )
}
