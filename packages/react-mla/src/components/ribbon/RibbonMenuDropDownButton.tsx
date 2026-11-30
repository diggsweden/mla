// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import viewService from '../../services/viewService'
import Icon from '../common/Icon'

interface Props {
  label: string
  title?: string
  iconName: string
  disabled?: boolean
  // What opens under the button, given a way to close it when a choice is made
  children: (close: () => void) => ReactNode
}

// A large button of the ribbon, as RibbonMenuButton, that opens a menu under it
function RibbonMenuDropDownButton (props: Props) {
  const theme = viewService.getTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    return () => { document.removeEventListener('mousedown', outside) }
  }, [open])

  return (
    <div ref={ref} className="m:relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        className={(open ? 'm:border-blue-300 m:bg-blue-100 ' : 'm:border-transparent ') + 'm:min-w-[64px] m:m-1 m:mb-2 m:px-1 m:text-base m:border m:enabled:hover:bg-blue-100 m:enabled:hover:border-blue-400 m:disabled:opacity-50 m:disabled:cursor-default'}
        onClick={() => { setOpen(!open) }}
        title={props.title}
        disabled={props.disabled}
      >
        <Icon name={props.iconName} color={theme.Icon} className="m:relative m:h-9 m:w-9 m:mb-1 m:m-auto" />
        <span className="m:inline-flex m:items-center">
          {props.label}
          <Icon name="outlined_arrow_left" className="m:text-primary m:h-4 m:w-4 m:-rotate-90" />
        </span>
      </button>
      {open &&
        <div className="m:absolute m:left-0 m:top-full m:z-50 m:bg-white m:text-sm m:shadow-sm m:border m:border-gray-400">
          {props.children(() => { setOpen(false) })}
        </div>}
    </div>
  )
}

export default RibbonMenuDropDownButton
