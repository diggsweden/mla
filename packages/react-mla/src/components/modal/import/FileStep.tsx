// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type DragEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IImportFormat } from '../../../interfaces/configuration'
import { ENCODINGS, type FormatProblem, dateExample, firstRow } from '../../../utils/import/format'
import type { ImportFile } from '../../../utils/import/read'
import Icon from '../../common/Icon'
import { link } from '../../tools/ImportParts'
import { sectionLabel } from '../../tools/ToolParts'
import type { SampleFile } from './template-draft'
import { FormatFields } from './TemplateFields'


// The rows of the file that are shown
const PREVIEW = 4

interface Props {
  sample?: SampleFile
  format: IImportFormat
  file?: ImportFile
  problem?: FormatProblem
  onFile: (file: File) => void
  onFormat: (format: Partial<IImportFormat>) => void
}

// The first step of a new template: a file to try with, and how it is written
export default function FileStep (props: Props) {
  const { t, i18n } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { format, file, problem } = props

  const choose = <input ref={input} type="file" accept=".csv,.txt,text/csv" className="m:hidden" aria-label={t('choose file')}
    onChange={(e) => { const f = e.target.files?.[0]; if (f) props.onFile(f); e.target.value = '' }} />

  if (props.sample == null) {
    const onDrop = (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setOver(false)
      const f = e.dataTransfer.files[0]
      if (f) props.onFile(f)
    }
    return <div className="m:flex m:flex-col m:gap-3">
      {choose}
      <span className="m:text-[13px] m:text-gray-700">{t('template sample info')}</span>
      <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => { setOver(false) }} onDrop={onDrop}
        className={'m:flex m:flex-col m:items-center m:gap-2 m:text-center m:px-3 m:py-10 m:rounded-lg m:border-2 m:border-dashed ' + (over ? 'm:border-primary m:bg-blue-50' : 'm:border-blue-200 m:bg-slate-50')}>
        <Icon name="upload_file" className="m:w-8 m:h-8 m:text-primary" />
        <span className="m:text-[13px] m:font-semibold">{t('template drop sample')}</span>
        <span className="m:text-[12px] m:text-gray-600">{t('or')} <button type="button" onClick={() => { input.current?.click() }} className="m:text-blue-700 m:hover:underline m:cursor-pointer">{t('choose a file')}</button></span>
      </div>
    </div>
  }

  const read = file != null && problem == null ? firstRow(file, format, i18n.language) : []
  const problemColumn = problem != null ? file?.columns.indexOf(problem.column) : undefined

  return <div className="m:flex m:flex-col m:gap-4">
    {choose}
    <div className="m:flex m:items-center m:gap-2.5 m:rounded-md m:border m:border-gray-200 m:px-3 m:py-2">
      <Icon name="task" className="m:w-5 m:h-5 m:shrink-0 m:text-green-700" />
      <span className="m:flex m:flex-col m:flex-1 m:min-w-0">
        <span className="m:text-[13px] m:font-semibold m:truncate">{props.sample.name}</span>
        <span className="m:text-[12px] m:text-gray-600">{t('template sample rows', { count: file?.records.length ?? 0 })}</span>
      </span>
      <button type="button" className={link} onClick={() => { input.current?.click() }}>{t('change file')}</button>
    </div>

    <FormatFields format={format} encodings={ENCODINGS} id="template" dateProblem={problem != null} onFormat={props.onFormat} />

    {file != null && <div className="m:flex m:flex-col m:gap-1.5">
      <span className={sectionLabel}>{t('preview')} <span className="m:normal-case m:font-normal m:tracking-normal">· {t('template first rows', { count: Math.min(PREVIEW, file.records.length) })}</span></span>
      <div className="m:overflow-x-auto m:rounded-md m:border m:border-gray-200">
        <table className="m:w-full m:border-collapse m:text-[12px]">
          <thead><tr>{file.columns.map((c, i) => <th key={i} className={'m:px-2 m:py-1.5 m:text-left m:font-semibold m:whitespace-nowrap m:border-b m:border-gray-200 ' + (i === problemColumn ? 'm:bg-red-100 m:text-red-900' : 'm:bg-gray-50')}>{c}</th>)}</tr></thead>
          <tbody>
            {file.records.slice(0, PREVIEW).map(r => <tr key={r.line}>{file.columns.map((_, i) => (
              <td key={i} className={'m:px-2 m:py-1 m:whitespace-nowrap m:border-b m:border-gray-100 ' + (i === problemColumn ? 'm:bg-red-50 m:text-red-900' : 'm:text-gray-800')}>{r.cells[i] ?? ''}</td>
            ))}</tr>)}
          </tbody>
        </table>
      </div>
    </div>}

    {problem != null && <div role="alert" className="m:flex m:items-start m:gap-2 m:rounded-md m:border m:border-red-200 m:bg-red-50 m:px-3 m:py-2.5 m:text-[13px]">
      <Icon name="error" className="m:w-4 m:h-4 m:mt-0.5 m:shrink-0 m:text-red-700" />
      <span>{t('template date problem', { column: problem.column, value: problem.value, format: dateExample(format.Date) })}</span>
    </div>}
    {file != null && file.records.length === 0 && <div role="alert" className="m:rounded-md m:border m:border-red-200 m:bg-red-50 m:px-3 m:py-2.5 m:text-[13px]">{t('template no rows')}</div>}
    {file != null && problem == null && file.columns.length === 1 && file.records.length > 0 && <div role="status" className="m:flex m:items-start m:gap-2 m:rounded-md m:border m:border-orange-200 m:bg-orange-50 m:px-3 m:py-2.5 m:text-[13px]">
      <Icon name="warning" className="m:w-4 m:h-4 m:mt-0.5 m:shrink-0 m:text-orange-700" />{t('template one column')}
    </div>}
    {read.length > 0 && <span className="m:text-[13px]"><b>{t('template first row read')}</b> {read.map(r => r.column + ' ' + r.text).join(' · ')}</span>}
  </div>
}
