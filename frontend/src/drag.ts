import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

const HOLD = 300 // ms a finger rests on a topic before it lifts; moving sooner scrolls the page
const SLOP = 8 // px the pointer may wander before it counts as moving
const EDGE = 100 // px from the top or bottom of the screen where the page starts to scroll

/**
 * Drags anything with data-id onto anything with data-day inside the returned ref.
 * Written straight to the elements, so the topic stays under the finger.
 */
export function useDragToDay(onMove: (id: string, day: number) => void) {
  const box = useRef<HTMLDivElement>(null)
  const drop = useRef(onMove)
  useEffect(() => { drop.current = onMove })

  useEffect(() => {
    const el = box.current!
    let row: HTMLElement | null = null // pressed, maybe not lifted yet
    let copy: HTMLElement | null = null // what follows the pointer once lifted
    let over: HTMLElement | null = null
    let pointer = 0, hold = 0, frame = 0, last = 0, ended = -Infinity
    let from = { x: 0, y: 0 }, at = from

    const aim = (day: HTMLElement | null) => {
      if (over) delete over.dataset.over
      over = day
      if (over) over.dataset.over = ''
    }
    const place = () => {
      copy!.style.translate = `${at.x - from.x}px ${at.y - from.y}px`
      const hit = document.elementFromPoint(at.x, at.y)
      aim(hit?.closest<HTMLElement>('[data-day]') || (hit === el ? over : null)) // between two days, the last one stays chosen
    }
    const follow = (now: number) => {
      const ms = Math.min(now - last, 50)
      last = now
      const up = EDGE - at.y, down = at.y - (innerHeight - EDGE)
      // Only towards the edge, or a topic lifted near it would run off at once.
      if (up > 0 && at.y < from.y - SLOP) scrollBy(0, (-up * ms) / 100)
      else if (down > 0 && at.y > from.y + SLOP) scrollBy(0, (down * ms) / 100)
      place()
      frame = requestAnimationFrame(follow)
    }
    const lift = () => {
      clearTimeout(hold)
      const r = row!.getBoundingClientRect()
      copy = row!.cloneNode(true) as HTMLElement
      copy.classList.add('lifted')
      copy.inert = true
      Object.assign(copy.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
      document.body.append(copy)
      document.body.dataset.dragging = row!.dataset.held = ''
      last = performance.now()
      place()
      frame = requestAnimationFrame(follow)
    }
    const end = (save: boolean) => {
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      const held = row, lifted = copy, day = over
      row = copy = null
      if (!held || !lifted) return
      ended = performance.now()
      aim(null)
      delete held.dataset.held
      delete document.body.dataset.dragging
      const id = held.dataset.id!
      if (save && day && !day.contains(held)) flushSync(() => drop.current(id, Number(day.dataset.day)))
      // It glides into its place, on the new day or back where it was.
      const home = el.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)
      if (!home) return lifted.remove()
      const r = home.getBoundingClientRect()
      home.dataset.held = ''
      lifted.animate({ translate: `${r.left - parseFloat(lifted.style.left)}px ${r.top - parseFloat(lifted.style.top)}px`, scale: 1 }, { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
        .finished.finally(() => { lifted.remove(); delete home.dataset.held })
    }

    const down = (e: PointerEvent) => {
      if (row || e.button || e.ctrlKey || !e.isPrimary) return
      row = (e.target as Element).closest<HTMLElement>('[data-id]')
      if (!row) return
      pointer = e.pointerId
      from = at = { x: e.clientX, y: e.clientY }
      if (e.pointerType !== 'mouse') hold = window.setTimeout(lift, HOLD)
    }
    const move = (e: PointerEvent) => {
      if (!row || e.pointerId !== pointer) return
      at = { x: e.clientX, y: e.clientY }
      if (copy || Math.hypot(at.x - from.x, at.y - from.y) < SLOP) return
      if (e.pointerType === 'mouse') lift()
      else end(false) // that is scrolling
    }
    const up = (e: PointerEvent) => {
      if (!row || e.pointerId !== pointer) return
      at = { x: e.clientX, y: e.clientY }
      if (copy) place()
      end(true)
    }
    const cancel = (e: PointerEvent) => { if (e.pointerId === pointer) end(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end(false) }
    const still = (e: Event) => { if (copy && e.cancelable) e.preventDefault() } // no scrolling or menu while dragging
    const click = (e: MouseEvent) => { if (performance.now() - ended < 300) { e.stopPropagation(); e.preventDefault() } } // letting go isn't a tap

    el.addEventListener('pointerdown', down)
    el.addEventListener('touchmove', still, { passive: false })
    el.addEventListener('contextmenu', still)
    el.addEventListener('click', click, true)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    addEventListener('keydown', key)
    return () => { // the listeners on el go with it
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
      removeEventListener('keydown', key)
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      copy?.remove()
      delete document.body.dataset.dragging
    }
  }, [])
  return box
}
