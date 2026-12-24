import { useEffect, useState } from 'react'
import { api } from '../api'
import { connectPush, pushState, turnOnPush } from '../push'
import { useStore } from '../store'
import Icon from './Icon'

/** Turns notifications on for this device, and sends a test. `ask`: only shown while they are off. */
export default function Notify({ ask }: { ask?: boolean }) {
  const { session, say } = useStore()
  const [state, setState] = useState(pushState)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (session) api.notify(session.token).then((r) => setReady(r.ready), () => {}) }, [session])
  if (!session || !ready || (ask && state !== 'off')) return null

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try { await work() } catch { say('That didn’t work. Check your internet connection and try again.') }
    setBusy(false)
  }
  const on = () => run(async () => {
    const now = await turnOnPush(session.token)
    setState(now)
    say(now === 'on' ? 'Notifications are on for this device.' : 'Notifications stay off. You can allow them later in this device’s settings.')
  })
  const test = () => run(async () => {
    await connectPush(session.token)
    say((await api.notifyTest(session.token)).sent ? 'Sent. It should appear in a few seconds.' : 'The test couldn’t be sent. Try again in a minute.')
  })
  return (
    <section className="panel notice bell">
      <Icon name="bell" />
      <div>
        <p><strong>Notifications</strong></p>
        <p className="muted">{state === 'on' ? 'On for this device: nudges, posts, comments, and a reminder after 8 pm if you still have something to do.'
          : state === 'blocked' ? 'Blocked for this app. Allow them in this device’s settings, under Notifications.'
          : state === 'unsupported' ? 'Not available here. On an iPhone, open The Match from the Home Screen.'
          : 'Hear about nudges, posts and comments, and get an evening reminder if you still have something to do.'}</p>
        {state === 'off' && <button className="button" disabled={busy} onClick={on}>Turn on</button>}
        {state === 'on' && <button className="button soft" disabled={busy} onClick={test}>Send a test</button>}
      </div>
    </section>
  )
}
