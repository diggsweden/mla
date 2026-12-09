// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../../common/Icon'
import type { ColumnRow } from './export-draft'

interface Props {
  // The heading of the group, as a relation has three
  title?: string
  // Before the ids of the fields, so that each group has its own
  id: string
  rows: ColumnRow[]
  onChange: (rows: ColumnRow[]) => void
}

function move (rows: ColumnRow[], from: number, to: number): ColumnRow[] {
  const result = [...rows]
  const [row] = result.splice(from, 1)
  result.splice(to, 0, row)
  return result
}

// The columns that can be in the file. A column is checked to be in it, dragged or moved with the arrow keys to its place, and
// its header can be written over
export default function ColumnList (props: Props) {
  const { t } = useTranslation()
  const [dragging, setDragging] = useState<number>()

  function change (index: number, changes: Partial<ColumnRow>) {
    props.onChange(props.rows.map((x, i) => i === index ? { ...x, ...changes } : x))
  }

  function keys (e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const to = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : undefined
    if (to == null || to < 0 || to >= props.rows.length) {
      return
    }
    e.preventDefault()
    props.onChange(move(props.rows, index, to))
    // The handle keeps the focus where the row went
    const list = e.currentTarget.closest('ul')
    requestAnimationFrame(() => { list?.querySelectorAll<HTMLButtonElement>('[data-handle]')[to]?.focus() })
  }

  return <div role="group" aria-label={props.title} className="m:flex m:flex-col">
    {props.title != null && <span className="m:px-2 m:pt-2.5 m:pb-1 m:text-[11px] m:font-bold m:uppercase m:tracking-wide m:text-gray-600">{props.title}</span>}
    <ul className="m:flex m:flex-col">
      {props.rows.map((row, index) => {
        const id = `${props.id}-${row.value}`
        return <li key={row.value} draggable
          onDragStart={(e) => { e.dataTransfer.setData('text/plain', row.value); e.dataTransfer.effectAllowed = 'move'; setDragging(index) }}
          onDragEnd={() => { setDragging(undefined) }}
          onDragOver={(e) => {
            if (dragging == null) return
            e.preventDefault()
            if (dragging !== index) {
              props.onChange(move(props.rows, dragging, index))
              setDragging(index)
            }
          }}
          onDrop={(e) => { e.preventDefault(); setDragging(undefined) }}
          className={'m:grid m:grid-cols-[24px_20px_minmax(0,1fr)_minmax(0,1fr)] m:items-center m:gap-2 m:px-1 m:py-1 m:rounded ' +
            (dragging === index ? 'm:bg-blue-50 m:opacity-60' : 'm:hover:bg-gray-50')}>
          <button type="button" data-handle onKeyDown={(e) => { keys(e, index) }}
            aria-label={t('export move column', { name: row.name })} title={t('drag or use arrow keys')}
            className="m:flex m:h-7 m:w-6 m:items-center m:justify-center m:text-gray-500 m:cursor-grab">
            <Icon name="drag_indicator" className="m:w-[18px] m:h-[18px]" />
          </button>
          <input id={id} type="checkbox" checked={row.on} onChange={(e) => { change(index, { on: e.target.checked }) }} className="m:h-4 m:w-4 m:accent-primary" />
          <span className="m:flex m:items-center m:gap-1.5 m:min-w-0">
            <label htmlFor={id} className="m:truncate m:text-[13px] m:cursor-pointer">{row.name}</label>
            {row.mla && <span className="m:shrink-0 m:rounded m:bg-gray-100 m:px-1.5 m:text-[11px] m:font-semibold m:text-gray-700">{t('export from mla')}</span>}
          </span>
          {row.on
            ? <input type="text" aria-label={t('export header of', { name: row.name })} value={row.header} onChange={(e) => { change(index, { header: e.target.value }) }}
              className="m:h-7 m:w-full m:rounded-md m:border m:border-gray-300 m:bg-white m:px-2 m:text-[13px]" />
            : <span />}
        </li>
      })}
    </ul>
  </div>
}
