// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SkippedRow } from '../../utils/import/read'
import type { SummaryRow } from '../../utils/import/summary'
import viewService from '../../services/viewService'
import Icon from '../common/Icon'
import { download } from '../../utils/import/download'

// The rows that are shown before Show all
const SHOWN = 3

export const link = 'm:text-[12px] m:font-semibold m:text-blue-700 m:hover:underline m:cursor-pointer'
export const wideButton = 'm:w-full m:h-[34px] m:flex m:items-center m:justify-center m:gap-2 m:rounded-md m:border m:bg-white m:text-[13px] m:font-semibold m:cursor-pointer'
export const plainWide = wideButton + ' m:border-gray-300 m:text-gray-900 m:hover:bg-gray-50'

// The icon of what is added: the one of the entity type, and a sign for links and events, which have none of their own
function iconOf (row: SummaryRow): { icon: string, color?: string } {
  if (row.kind === 'entity') {
    const view = viewService.getView(row.typeId)
    return { icon: view.Icon ?? 'help', color: view.Color }
  }
  return { icon: row.kind === 'link' ? 'trending_flat' : 'schedule' }
}

// The types as rows with lines between them, the icon and the name to the left and the number to the right, as the names of
// the configuration are in the singular and cannot be put after a number
export function SummaryList (props: { rows: SummaryRow[], done?: boolean }) {
  const { t } = useTranslation()
  const line = props.done ? 'm:divide-green-200' : 'm:divide-gray-200 m:border-y m:border-gray-200'
  return <ul className={'m:flex m:flex-col m:divide-y ' + line}>
    {props.rows.map(r => {
      const { icon, color } = iconOf(r)
      return <li key={r.kind + r.typeId} className="m:flex m:items-center m:gap-2.5 m:py-2 m:text-[13px]">
        <Icon name={icon} color={color} className="m:w-[18px] m:h-[18px] m:shrink-0 m:text-primary" />
        <span className="m:flex m:flex-col m:min-w-0 m:flex-1">
          <span className="m:truncate">{r.name}</span>
          {r.existing > 0 && <span className="m:text-[12px] m:text-gray-600">{t('import already', { count: r.existing })}</span>}
        </span>
        <span className="m:font-semibold m:tabular-nums">{r.count.toLocaleString()}</span>
      </li>
    })}
  </ul>
}

export function Skipped (props: { rows: SkippedRow[], file: string }) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const shown = all ? props.rows : props.rows.slice(0, SHOWN)
  const save = () => {
    download(props.file.replace(/\.[^.]*$/, '') + '-' + t('import skipped file') + '.csv',
      [t('import line header') + ';' + t('import reason header'), ...props.rows.map(r => r.line + ';"' + r.reason.replace(/"/g, '""') + '"')].join('\r\n'))
  }

  return <div role="status" className="m:flex m:flex-col m:gap-1 m:rounded-md m:border m:border-orange-200 m:bg-orange-50 m:px-3 m:py-2.5 m:text-[12.5px]">
    <span className="m:flex m:items-center m:gap-2 m:font-semibold"><Icon name="warning" className="m:w-4 m:h-4 m:text-orange-700" />{t('import skipped', { count: props.rows.length })}</span>
    <ul className={'m:flex m:flex-col m:gap-0.5 ' + (all ? 'm:max-h-60 m:overflow-y-auto' : '')}>
      {shown.map(r => <li key={r.line}>{t('import line', { line: r.line, reason: r.reason })}</li>)}
    </ul>
    <span className="m:text-[12px] m:text-gray-600">{t('import skipped info')}</span>
    <span className="m:flex m:gap-3">
      {props.rows.length > SHOWN && <button type="button" className={link} onClick={() => { setAll(!all) }}>{all ? t('show fewer') : t('import show all', { count: props.rows.length })}</button>}
      <button type="button" className={link} onClick={save}>{t('save list')}</button>
    </span>
  </div>
}
