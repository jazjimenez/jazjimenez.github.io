import { useEffect, useMemo, useRef } from 'react'
import type { ClickSpec } from './BakedScene'

/**
 * Keyboard way into the room: one real button per clickable object, in a list that stays out of
 * sight until it has focus (Tab from the shot list reaches it). The 3D objects themselves can only
 * be picked with a pointer, so without this nothing in the room, not even the computer, could be
 * opened from the keyboard or a screen reader.
 *
 * It lives inside the R3F canvas tree, which can't render DOM, so (like the hover labels) it
 * builds its buttons by hand in #room-labels. Buttons are keyed by object id and updated in place,
 * so a label that changes after a click (the parol, the lamp) keeps its focus.
 */
export default function RoomKeys({ clickables, active }: { clickables: ClickSpec[]; active: boolean }) {
  const handlers = useRef(new Map<string, () => void>())
  const nav = useMemo(() => {
    const el = document.createElement('nav')
    el.className = 'room-keys'
    el.setAttribute('aria-label', 'Things in the room')
    const title = document.createElement('p')
    title.className = 'room-keys__title'
    title.textContent = 'In the room'
    title.setAttribute('aria-hidden', 'true')
    el.appendChild(title)
    el.appendChild(document.createElement('ul'))
    return el
  }, [])

  useEffect(() => {
    document.getElementById('room-labels')?.appendChild(nav)
    return () => nav.remove()
  }, [nav])

  const list = active ? clickables : []
  // the latest click handlers, for buttons built in an earlier render
  useEffect(() => {
    for (const c of list) handlers.current.set(c.id, c.onClick)
  })
  const signature = list.map((c) => `${c.id}\u0000${c.label}`).join('\u0001')

  useEffect(() => {
    const ul = nav.querySelector('ul')!
    const ids = new Set(list.map((c) => c.id))
    for (const li of [...ul.children] as HTMLLIElement[]) if (!ids.has(li.dataset.id!)) li.remove()
    for (const c of list) {
      let li = ul.querySelector<HTMLLIElement>(`li[data-id="${c.id}"]`)
      if (!li) {
        li = document.createElement('li')
        li.dataset.id = c.id
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'room-keys__btn'
        b.addEventListener('click', () => handlers.current.get(c.id)?.())
        li.appendChild(b)
        ul.appendChild(li)
      }
      const b = li.firstChild as HTMLButtonElement
      if (b.textContent !== c.label) b.textContent = c.label
    }
    nav.hidden = list.length === 0
  }, [signature]) // eslint-disable-line react-hooks/exhaustive-deps -- `signature` captures what changed in `list`

  return null
}
