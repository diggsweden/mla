// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IImportFormat } from '../../../interfaces/configuration'
import { DATE_FORMATS, DELIMITERS, dateExample } from '../../../utils/import/format'
import Icon from '../../common/Icon'
import IconPicker from '../../common/IconPicker'

export const field = 'm:h-8 m:w-full m:rounded-md m:border m:border-gray-300 m:bg-white m:px-2 m:text-[13px]'
export const fieldLabel = 'm:text-[12.5px] m:font-semibold'

interface FormatProps {
  format: IImportFormat
  encodings: readonly string[]
  // Before the ids of the fields, so that the labels find them
  id: string
  // The date format is marked when the dates cannot be read with it
  dateProblem?: boolean
  onFormat: (format: Partial<IImportFormat>) => void
}

// How a file is written, the same fields in the same order in the templates of the import and of the export
export function FormatFields (props: FormatProps) {
  const { t } = useTranslation()
  const { format, id } = props
  const delimiterName: Record<string, string> = { ';': t('semicolon'), ',': t('comma delimiter'), '\t': t('tab'), '|': t('vertical bar') }
  const encodingName: Record<string, string> = { 'utf-8': 'UTF-8', 'windows-1252': 'Windows-1252 (ANSI)', 'iso-8859-1': 'ISO-8859-1 (Latin-1)', 'utf-16le': 'UTF-16' }

  return <div className="m:grid m:grid-cols-5 m:gap-3">
    <div className="m:flex m:flex-col m:gap-1"><label htmlFor={id + '-delimiter'} className={fieldLabel}>{t('delimiter')}</label>
      <select id={id + '-delimiter'} className={field} value={format.Delimiter} onChange={(e) => { props.onFormat({ Delimiter: e.target.value }) }}>
        {DELIMITERS.map(d => <option key={d} value={d}>{delimiterName[d]}</option>)}
      </select>
    </div>
    <div className="m:flex m:flex-col m:gap-1"><label htmlFor={id + '-encoding'} className={fieldLabel}>{t('encoding')}</label>
      <select id={id + '-encoding'} className={field} value={format.Encoding} onChange={(e) => { props.onFormat({ Encoding: e.target.value }) }}>
        {props.encodings.map(d => <option key={d} value={d}>{encodingName[d]}</option>)}
      </select>
    </div>
    <div className="m:flex m:flex-col m:gap-1"><span className={fieldLabel}>{t('headers')}</span>
      <label className="m:flex m:h-8 m:items-center m:gap-2 m:text-[13px]">
        <input type="checkbox" checked={format.Header} onChange={(e) => { props.onFormat({ Header: e.target.checked }) }} className="m:h-4 m:w-4 m:accent-primary" />{t('template on first row')}
      </label>
    </div>
    <div className="m:flex m:flex-col m:gap-1"><label htmlFor={id + '-decimal'} className={fieldLabel}>{t('decimal sign')}</label>
      <select id={id + '-decimal'} className={field} value={format.Decimal} onChange={(e) => { props.onFormat({ Decimal: e.target.value as ',' | '.' }) }}>
        <option value=",">{t('comma')} (1 250,50)</option>
        <option value=".">{t('point')} (1,250.50)</option>
      </select>
    </div>
    <div className="m:flex m:flex-col m:gap-1"><label htmlFor={id + '-date-format'} className={fieldLabel}>{t('template date written')}</label>
      <select id={id + '-date-format'} className={field + (props.dateProblem === true ? ' m:border-red-600' : '')} value={format.Date} onChange={(e) => { props.onFormat({ Date: e.target.value }) }}>
        {DATE_FORMATS.map(d => <option key={d} value={d}>{dateExample(d)}</option>)}
      </select>
    </div>
  </div>
}

// The icon the users know a template by, chosen among those of MLA
export function IconField (props: { icon?: string, fallback: string, onIcon: (icon?: string) => void }) {
  const { t } = useTranslation()
  const [picking, setPicking] = useState(false)
  return <div className="m:relative m:flex m:flex-col m:gap-1">
    <span className={fieldLabel}>{t('icon')}</span>
    <button type="button" aria-haspopup="true" aria-expanded={picking} onClick={() => { setPicking(!picking) }} className={field + ' m:flex m:items-center m:gap-2 m:text-left m:cursor-pointer'}>
      <Icon name={props.icon ?? props.fallback} className="m:w-[18px] m:h-[18px] m:text-primary" />
      <span className="m:flex-1">{props.icon ?? t('template no icon')}</span>
      <Icon name={picking ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} className="m:w-4 m:h-4 m:text-gray-600" />
    </button>
    {picking && <div className="m:absolute m:top-full m:left-0 m:z-10 m:mt-1 m:rounded-md m:border m:border-gray-300 m:bg-white m:shadow-lg">
      <IconPicker selected={props.icon} onSelect={(icon) => { props.onIcon(icon); setPicking(false) }} />
    </div>}
  </div>
}
