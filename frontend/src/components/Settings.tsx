import { useState } from 'react'
import { Code, RECOMMENDED, waitKey, type Waits } from '../schedule'
import { useStore } from '../store'
import { savedTheme, saveTheme, type Theme } from '../theme'

const THEMES: [Theme | null, string][] = [[null, 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]

export function Appearance() {
  const [theme, setTheme] = useState(savedTheme)
  return (
    <>
      <h3>Appearance</h3>
      <div className="switch" role="group" aria-label="Appearance">
        {THEMES.map(([t, name]) => <button key={name} aria-pressed={theme === t} onClick={() => { saveTheme(t); setTheme(t) }}>{name}</button>)}
      </div>
    </>
  )
}

const MINUTES = [1, 5, 10, 15, 20, 30, 45, 60]
const FIRST = [...Array.from({ length: 14 }, (_, i) => i + 1), 21, 30, 45, 60]
const ROWS: [keyof Waits, string, number[]][] = [['forgot', 'Forgot', MINUTES], ['hard', 'Hard', MINUTES], ['got', 'Got it', FIRST.slice(0, -2)], ['easy', 'Easy', FIRST], ['longest', 'Longest wait', [7, 14, 21, 30, 45, 60, 90, 120, 180]]]

export function CardTiming() {
  const { progress, record } = useStore()
  const { waits, own } = progress.timingAt(Date.now())
  const [open, setOpen] = useState(own)
  const save = (k: keyof Waits, n: number) => record(waitKey(k), Code.wait, n === RECOMMENDED[k] ? 0 : n)
  const reset = () => { for (const [k] of ROWS) if (waits[k] !== RECOMMENDED[k]) save(k, RECOMMENDED[k]); setOpen(false) }
  return (
    <>
      <h3>When cards come back</h3>
      <div className="switch" role="group" aria-label="When cards come back">
        <button aria-pressed={!open} onClick={reset}>Recommended</button>
        <button aria-pressed={open} onClick={() => setOpen(true)}>My own</button>
      </div>
      {!open ? <p className="muted small">Worked out from your answers with FSRS, the newer method in Anki.</p> : <>
        <div className="waits">
          {ROWS.map(([k, name, all]) => {
            const min = k === 'easy' ? waits.got + 1 : 0, unit = k === 'forgot' || k === 'hard' ? 'min' : 'day'
            const list = all.filter((n) => n >= min).concat(all.includes(waits[k]) ? [] : waits[k]).sort((a, b) => a - b)
            return (
              <label key={k}>{name}
                <select value={waits[k]} onChange={(e) => save(k, Number(e.target.value))}>
                  {list.map((n) => <option key={n} value={n}>{n} {unit === 'min' ? 'min' : n === 1 ? 'day' : 'days'}{n === RECOMMENDED[k] ? ' (recommended)' : ''}</option>)}
                </select>
              </label>
            )
          })}
        </div>
        <p className="muted small">Got it and Easy are for the first time you see a card. Later waits grow from there, up to the longest wait. Changes count from your next answer; cards already waiting keep their day.</p>
      </>}
    </>
  )
}
