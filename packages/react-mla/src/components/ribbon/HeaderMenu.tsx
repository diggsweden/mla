// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import Icon from '../common/Icon'

interface Props {
  label: string
  // The choices of the menu. run gives a click handler that closes the menu and then does the action
  children: (run: (action: () => void) => () => void) => ReactNode
}

// A menu in the header, as Arkiv and Tillägg, opened from a button with its name
function HeaderMenu (props: Props) {
  const [show, setShow] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // The first choice has the focus when the menu opens, so that it is used with the keys
  useEffect(() => {
    if (show) {
      menu.current?.querySelector<HTMLElement>('[data-menu-item]:not([aria-disabled])')?.focus({ preventScroll: true })
    }
  }, [show])

  function close () {
    setShow(false)
    button.current?.focus({ preventScroll: true })
  }

  function run (action: () => void) {
    return () => {
      setShow(false)
      action()
    }
  }

  // Up and down between the choices, and Escape closes it
  function onKeyDown (e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])
      const index = items.indexOf(e.target as HTMLElement)
      items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
  }

  return <>
    <button ref={button} type="button" aria-haspopup="menu" aria-expanded={show} onClick={() => { setShow(!show) }}
      className={'m:flex m:items-center m:gap-0.5 m:h-8 m:pl-2.5 m:pr-1.5 m:rounded-md m:text-[14px] m:cursor-pointer m:text-white ' + (show ? 'm:bg-white/20' : 'm:hover:bg-white/15')}>
      {props.label}
      <Icon name="keyboard_arrow_down" className="m:w-4 m:h-4" />
    </button>
    {show && <div className="m:fixed m:inset-0 m:z-40" onClick={() => { setShow(false) }} onContextMenu={(e) => { e.preventDefault(); setShow(false) }} />}
    {show &&
      <div ref={menu} role="menu" aria-label={props.label} onKeyDown={onKeyDown}
        className="m:absolute m:left-0 m:top-full m:mt-1 m:z-50 m:w-56 m:bg-white m:border m:border-gray-300 m:rounded-lg m:shadow-[0_10px_28px_rgba(28,36,48,0.18),0_2px_6px_rgba(28,36,48,0.08)] m:p-1 m:flex m:flex-col m:text-gray-900">
        {props.children(run)}
      </div>}
  </>
}

export default HeaderMenu
