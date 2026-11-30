// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { ReactNode } from 'react'
import { pressable } from './pressable'

// One of the values in a menu, marked when it is the one that is chosen
export default function RibbonMenuChoice (props: { selected: boolean, onSelect: () => void, children: ReactNode }) {
  return <div
    {...pressable(props.onSelect)}
    aria-pressed={props.selected}
    className={(props.selected ? 'm:bg-gray-200 ' : '') + 'm:flex m:items-center m:justify-between m:gap-3 m:px-3 m:py-1 m:whitespace-nowrap m:hover:bg-blue-100'}
  >
    {props.children}
  </div>
}
