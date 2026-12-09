// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IImportTemplate } from '../../../interfaces/configuration'
import useMainStore from '../../../store/main-store'
import { type ImportFile, missingColumns, readCsvFile, readRows, templateQuestions } from '../../../utils/import/read'
import { summarize } from '../../../utils/import/summary'
import Icon from '../../common/Icon'
import IconPicker from '../../common/IconPicker'
import { Skipped, SummaryList, plainWide } from '../../tools/ImportParts'
import { sectionLabel } from '../../tools/ToolParts'
import { field, fieldLabel } from './FileStep'
import type { Draft } from './template-draft'

interface Props {
  draft: Draft
  template: IImportTemplate
  file: ImportFile
  onChange: (changes: Partial<Pick<Draft, 'name' | 'icon' | 'description'>>) => void
}

// The last step: the template is tried as the user will use it, and given the name and icon the users choose it by
export default function TrialStep (props: Props) {
  const { t } = useTranslation()
  const { draft, template } = props
  const chart = useMainStore(s => s.entities)
  const chartLinks = useMainStore(s => s.links)

  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [other, setOther] = useState<{ name: string, file: ImportFile }>()
  const [error, setError] = useState<string>()
  const [picking, setPicking] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const file = other?.file ?? props.file
  const fileName = other?.name ?? draft.sample?.name ?? ''
  const questions = useMemo(() => templateQuestions(template), [template])
  const missing = useMemo(() => missingColumns(template, file), [template, file])
  const answered = questions.every(q => (answers[q.key] ?? '').trim() !== '')
  const result = useMemo(() => missing.length === 0 && answered ? readRows(template, file, answers) : undefined, [template, file, missing, answered, answers])
  const summary = useMemo(() => result ? summarize(result, chart, chartLinks) : undefined, [result, chart, chartLinks])

  // Another file, as the first file is often kinder than those that follow
  function tryOther (chosen: File | undefined) {
    if (chosen == null) return
    setError(undefined)
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result
      if (typeof text === 'string') setOther({ name: chosen.name, file: readCsvFile(text, template) })
    }
    reader.onerror = () => { setError(t('import could not read file')) }
    reader.readAsText(chosen, template.Format.Encoding)
  }

  return <div className="m:grid m:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] m:gap-6">
    <div className="m:flex m:flex-col m:gap-3">
      <input ref={input} type="file" accept=".csv,.txt,text/csv" className="m:hidden" aria-label={t('choose file')}
        onChange={(e) => { tryOther(e.target.files?.[0]); e.target.value = '' }} />
      <span className={sectionLabel}>{t('template trial')}</span>
      <span className="m:flex m:items-center m:gap-2 m:text-[13px]"><Icon name="task" className="m:w-4 m:h-4 m:text-green-700" />{fileName}</span>

      {questions.map(q => (
        <div key={q.key} className="m:flex m:flex-col m:gap-1 m:rounded-md m:border m:border-blue-200 m:bg-blue-50 m:px-3 m:py-2.5">
          <label htmlFor={'trial-' + q.key} className={fieldLabel}>{q.question}</label>
          <input id={'trial-' + q.key} type="text" className={field} value={answers[q.key] ?? ''} aria-describedby={'trial-help-' + q.key}
            onChange={(e) => { setAnswers({ ...answers, [q.key]: e.target.value }) }} />
          <span id={'trial-help-' + q.key} className="m:flex m:flex-col m:text-[12px] m:text-gray-600">{q.help && <span>{q.help}</span>}<span>{t('template trial answer')}</span></span>
        </div>
      ))}

      {missing.length > 0 && <div role="alert" className="m:flex m:flex-col m:gap-1 m:rounded-md m:border m:border-red-200 m:bg-red-50 m:px-3 m:py-2.5 m:text-[12.5px]">
        <span className="m:font-semibold">{t('import missing in file')}</span>
        <span>{missing.join(', ')}</span>
      </div>}
      {!answered && missing.length === 0 && <span className="m:text-[13px] m:text-gray-700">{t('template trial answer first')}</span>}
      {summary != null && result != null && <>
        {summary.rows.length > 0
          ? <div className="m:flex m:flex-col m:gap-1.5">
            <span className="m:text-[13px] m:font-semibold">{t('template trial adds')}</span>
            <SummaryList rows={summary.rows} />
          </div>
          : <span className="m:text-[13px] m:text-gray-700">{t('import nothing')}</span>}
        {result.skipped.length > 0 && <Skipped rows={result.skipped} file={fileName} />}
      </>}
      {error && <span role="alert" className="m:text-[12px] m:text-red-800">{error}</span>}
      <button type="button" className={plainWide} onClick={() => { input.current?.click() }}>
        <Icon name="upload_file" className="m:w-4 m:h-4 m:text-primary" />{t('template try another')}
      </button>
    </div>

    <div className="m:flex m:flex-col m:gap-3">
      <span className={sectionLabel}>{t('template as users see it')}</span>
      <label className="m:flex m:flex-col m:gap-1">
        <span className={fieldLabel}>{t('template name')}<span aria-hidden="true" className="m:ml-0.5 m:font-bold m:text-red-700">*</span></span>
        <input type="text" aria-required="true" className={field} value={draft.name} onChange={(e) => { props.onChange({ name: e.target.value }) }} />
      </label>
      <div className="m:relative m:flex m:flex-col m:gap-1">
        <span className={fieldLabel}>{t('icon')}</span>
        <button type="button" aria-haspopup="true" aria-expanded={picking} onClick={() => { setPicking(!picking) }} className={field + ' m:flex m:items-center m:gap-2 m:text-left m:cursor-pointer'}>
          <Icon name={draft.icon ?? 'upload_file'} className="m:w-[18px] m:h-[18px] m:text-primary" />
          <span className="m:flex-1">{draft.icon ?? t('template no icon')}</span>
          <Icon name={picking ? 'expand_less' : 'expand_more'} className="m:w-4 m:h-4 m:text-gray-600" />
        </button>
        {picking && <div className="m:absolute m:top-full m:left-0 m:z-10 m:mt-1 m:rounded-md m:border m:border-gray-300 m:bg-white m:shadow-lg">
          <IconPicker selected={draft.icon} onSelect={(icon) => { props.onChange({ icon }); setPicking(false) }} />
        </div>}
      </div>
      <div className="m:flex m:flex-col m:gap-1">
        <label htmlFor="template-description" className={fieldLabel}>{t('template description')}</label>
        <textarea id="template-description" rows={2} className={field + ' m:h-auto m:py-1.5'} value={draft.description} onChange={(e) => { props.onChange({ description: e.target.value }) }} />
      </div>
      <span className="m:text-[12px] m:text-gray-600">{t('template saved where')}</span>
    </div>
  </div>
}
