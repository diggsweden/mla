// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type ReactNode, type SyntheticEvent } from 'react'
import Icon from './Icon'

export interface ItemProps {
  icon?: string
  picture?: ReactNode
  iconColor?: string
  label: string
  hint?: string
  // Shown grayed out with the reason, instead of being left out
  reason?: string
  title?: string
  danger?: boolean
  checked?: boolean
  submenu?: boolean
  open?: boolean
  onClick?: () => void
  onOpen?: (e: SyntheticEvent) => void
}

const sectionLabel = 'm:px-2.5 m:pt-2 m:pb-0.5 m:text-[10.5px] m:font-bold m:tracking-wider m:uppercase m:text-gray-500'

export function Section (props: { label: string }) {
  return <div role="presentation" className={sectionLabel}>{props.label}</div>
}

export function Separator () {
  return <div role="separator" className="m:h-px m:bg-gray-200 m:my-1 m:-mx-1" />
}

export function Item (props: ItemProps) {
  const disabled = props.reason != null
  const color = props.danger ? 'm:text-red-700' : disabled ? 'm:text-gray-400' : 'm:text-gray-900'
  return (
    <button type="button" role="menuitem" data-menu-item="" aria-disabled={disabled || undefined} title={props.reason ?? props.title}
      aria-haspopup={props.submenu || undefined} aria-expanded={props.submenu ? props.open === true : undefined}
      onMouseEnter={props.onOpen}
      onClick={(e) => {
        if (props.submenu) {
          props.onOpen?.(e)
        } else if (!disabled) {
          props.onClick?.()
        }
      }}
      className={'m:flex m:items-center m:gap-2.5 m:h-7 m:px-2.5 m:rounded m:text-left m:text-[13px] m:w-full m:cursor-pointer m:outline-none ' + color + ' ' +
        (disabled ? 'm:cursor-default ' : '') +
        (props.open ? 'm:bg-blue-50 ' : '') +
        (props.danger ? 'm:hover:bg-red-50 m:focus-visible:bg-red-50' : 'm:hover:bg-blue-50 m:focus-visible:bg-blue-50')}>
      <span className={'m:w-4 m:h-4 m:shrink-0 m:flex m:items-center m:justify-center ' + (disabled ? 'm:opacity-50' : '')}>
        {props.picture ?? (props.icon != null && <Icon name={props.icon} color={props.iconColor} className="m:w-4 m:h-4" />)}
      </span>
      <span className="m:flex-1 m:truncate">{props.label}</span>
      {props.checked && <Icon name="check" className="m:w-4 m:h-4 m:text-primary" />}
      {disabled && <span className="m:text-[11.5px] m:text-gray-400 m:truncate m:max-w-[45%]">{props.reason}</span>}
      {!disabled && props.hint != null && <span className="m:text-[12px] m:text-gray-500 m:tabular-nums">{props.hint}</span>}
      {props.submenu && <Icon name="chevron_right" className="m:w-4 m:h-4 m:text-gray-400" />}
    </button>
  )
}
