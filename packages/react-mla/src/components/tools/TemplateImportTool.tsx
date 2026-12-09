// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type DragEvent, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import useImportStore, { importTemplates } from '../../store/import-store'
import useMainStore from '../../store/main-store'
import configService from '../../services/configurationService'
import NewTemplateDialog from '../modal/import/NewTemplateDialog'
import { missingColumns, readRows, templateColumns, templateQuestions } from '../../utils/import/read'
import { summarize } from '../../utils/import/summary'
import Icon from '../common/Icon'
import { Skipped, SummaryList, link, plainWide, wideButton } from './ImportParts'
import { primaryButton, secondaryButton, sectionLabel } from './ToolParts'

// More new entities than this make the chart hard to read, so the user is asked first
const MANY = 5000

// The import in the tool panel: choose a template and a file, answer the questions of the template, see what is added and add it
function TemplateImportTool () {
  const { t } = useTranslation()
  const own = useImportStore(s => s.own)
  const templates = useMemo(() => importTemplates(own), [own])
  // Templates are made by those who may, the others only use them
  const makes = configService.getConfiguration().Menu?.Archive?.ImportTemplates !== false
  const [making, setMaking] = useState(false)

  const template = useImportStore(s => s.template)
  const file = useImportStore(s => s.file)
  const answers = useImportStore(s => s.answers)
  const adding = useImportStore(s => s.adding)
  const done = useImportStore(s => s.done)
  const { chooseTemplate, setFile, clearFile, answer, add, again } = useImportStore.getState()
  const chart = useMainStore(s => s.entities)
  const chartLinks = useMainStore(s => s.links)
  const setSelected = useMainStore(s => s.setSelected)

  const [over, setOver] = useState(false)
  const [reading, setReading] = useState<number>()
  const [error, setError] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const reader = useRef<FileReader>(null)

  const questions = useMemo(() => template ? templateQuestions(template) : [], [template])
  const missing = useMemo(() => template && file ? missingColumns(template, file.parsed) : [], [template, file])
  const answered = questions.every(q => (answers[q.key] ?? '').trim() !== '')

  // The rows are read again when an answer changes, as an answer is a value of every row
  const result = useMemo(() => {
    if (template == null || file == null || missing.length > 0 || !answered) return undefined
    return readRows(template, file.parsed, answers)
  }, [template, file, missing, answered, answers])
  const summary = useMemo(() => result ? summarize(result, chart, chartLinks) : undefined, [result, chart, chartLinks])

  function read (list: FileList | null | undefined) {
    const chosen = list?.[0]
    if (chosen == null || template == null) return
    setError(undefined)
    const r = new FileReader()
    reader.current = r
    r.onprogress = (e) => { if (e.lengthComputable) setReading(e.loaded / e.total) }
    r.onload = (e) => {
      setReading(undefined)
      const text = e.target?.result
      if (typeof text === 'string') {
        setFile(chosen.name, chosen.size, text)
      }
    }
    r.onerror = () => {
      setReading(undefined)
      setError(t('import could not read file'))
    }
    r.onabort = () => { setReading(undefined) }
    setReading(0)
    r.readAsText(chosen, template.Format.Encoding)
  }

  function onDrop (e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setOver(false)
    read(e.dataTransfer.files)
  }

  // Quiet links at the bottom, so that no one thinks a template has to be made to import
  const templateActions = makes && <div className="m:flex m:items-center m:gap-4 m:px-3 m:py-2.5 m:border-t m:border-gray-200">
    <span className="m:text-[12px] m:font-semibold m:text-gray-600">{t('templates')}</span>
    <button type="button" className="m:inline-flex m:items-center m:gap-1 m:text-[12.5px] m:font-medium m:text-blue-800 m:hover:underline m:cursor-pointer" onClick={() => { setMaking(true) }}>
      <Icon name="add" className="m:w-4 m:h-4" />{t('new template')}
    </button>
    {making && <NewTemplateDialog onClose={() => { setMaking(false) }} />}
  </div>

  if (templates.length === 0) {
    return <div className="m:flex m:flex-col">
      <p className="m:px-3 m:py-3 m:text-[13px] m:text-gray-600">{t('import no templates')}</p>
      {templateActions}
    </div>
  }

  const fileInput = <input ref={input} type="file" accept=".csv,.txt,text/csv" className="m:hidden" aria-label={t('choose file')}
    onChange={(e) => { read(e.target.files); e.target.value = '' }} />

  // After the import: what was added in a card, then what to do with it, and last another import
  if (done != null && template != null) {
    return <div className="m:flex m:flex-col m:gap-4 m:px-3 m:py-3">
      {fileInput}
      <div role="status" className="m:flex m:flex-col m:gap-2.5 m:rounded-lg m:border m:border-green-200 m:bg-green-50 m:p-3">
        <span className="m:flex m:items-start m:gap-2">
          <Icon name="check_circle" className="m:w-5 m:h-5 m:shrink-0 m:text-green-700" />
          <span className="m:flex m:flex-col m:min-w-0">
            <span className="m:text-[14px] m:font-semibold m:leading-5">{t('import added title')}</span>
            <span className="m:text-[12px] m:text-gray-700 m:truncate" title={done.file}>{done.file}</span>
          </span>
        </span>
        <SummaryList rows={done.summary.rows} done />
        {done.skipped > 0 && <span className="m:flex m:items-center m:gap-1.5 m:text-[12px] m:text-gray-700">
          <Icon name="warning" className="m:w-3.5 m:h-3.5 m:text-orange-700" />{t('import were skipped', { count: done.skipped })}
        </span>}
      </div>

      <div className="m:flex m:flex-col m:gap-2">
        <button type="button" className={wideButton + ' m:border-primary m:text-primary m:hover:bg-blue-50'} onClick={() => { setSelected(done.ids) }}>
          <Icon name="select_all" className="m:w-4 m:h-4" />{t('select new')}
        </button>
        {/* Back to the templates and the file, with the same template chosen. Another template is chosen there */}
        <button type="button" className={plainWide} onClick={() => { again() }}>
          <Icon name="upload_file" className="m:w-4 m:h-4 m:text-primary" />{t('import another file')}
        </button>
      </div>
    </div>
  }

  if (adding) {
    return <div role="status" className="m:flex m:flex-col m:gap-2 m:px-3 m:py-3">
      <span className="m:text-[13px] m:font-semibold">{t('import adding')}</span>
      <div className="m:h-1.5 m:rounded m:bg-gray-200 m:overflow-hidden"><div className="m:h-full m:w-1/3 m:bg-primary m:animate-pulse" /></div>
    </div>
  }

  // Choose a template and a file
  if (template == null || file == null) {
    return <div className="m:flex m:flex-col">
      {fileInput}
      <span className={sectionLabel + ' m:px-3 m:pt-3 m:pb-1'}>{t('import what')}</span>
      <div role="radiogroup" aria-label={t('import what')} className="m:flex m:flex-col">
        {templates.map(x => (
          <button key={x.Id} type="button" role="radio" aria-checked={template?.Id === x.Id} onClick={() => { chooseTemplate(x) }}
            className={'m:flex m:items-start m:gap-2.5 m:px-3 m:py-2.5 m:border-b m:last:border-b-0 m:border-gray-100 m:text-left m:cursor-pointer ' + (template?.Id === x.Id ? 'm:bg-blue-50' : 'm:hover:bg-gray-50')}>
            <span className={'m:mt-0.5 m:w-4 m:h-4 m:shrink-0 m:rounded-full m:border-gray-500 ' + (template?.Id === x.Id ? 'm:border-[5px] m:border-blue-600' : 'm:border-[1.5px]')} />
            <Icon name={x.Icon ?? 'upload_file'} className="m:w-[18px] m:h-[18px] m:shrink-0 m:text-primary" />
            <span className="m:flex m:flex-col m:gap-0.5 m:min-w-0">
              <span className="m:flex m:items-center m:gap-1.5 m:text-[13px] m:font-semibold">{x.Name}
                {own.includes(x) && <span className="m:rounded m:bg-gray-100 m:px-1.5 m:text-[11px] m:font-semibold m:text-gray-700">{t('own template')}</span>}
              </span>
              <span className="m:text-[12px] m:text-gray-600">{x.Description}</span>
            </span>
          </button>
        ))}
      </div>
      {template != null && <div className="m:flex m:flex-col m:gap-2 m:px-3 m:py-3 m:border-t m:border-gray-100">
        <span className={sectionLabel}>{t('choose file')}</span>
        {reading == null
          ? <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => { setOver(false) }} onDrop={onDrop}
            className={'m:flex m:flex-col m:items-center m:gap-2 m:text-center m:px-3 m:py-5 m:rounded-lg m:border-2 m:border-dashed ' + (over ? 'm:border-primary m:bg-blue-50' : 'm:border-blue-200 m:bg-slate-50')}>
            <Icon name="upload_file" className="m:w-7 m:h-7 m:text-primary" />
            <span className="m:text-[13px] m:font-semibold">{t('drop file here')}</span>
            <span className="m:text-[12px] m:text-gray-600">{t('or')} <button type="button" onClick={() => { input.current?.click() }} className="m:text-blue-700 m:hover:underline m:cursor-pointer">{t('choose a file')}</button></span>
          </div>
          : <div role="status" className="m:flex m:flex-col m:gap-1.5">
            <span className="m:text-[12px] m:text-gray-600">{t('import reading')}</span>
            <div className="m:h-1.5 m:rounded m:bg-gray-200 m:overflow-hidden"><div className="m:h-full m:bg-primary" style={{ width: Math.round(reading * 100) + '%' }} /></div>
            <button type="button" className={secondaryButton + ' m:self-start'} onClick={() => { reader.current?.abort() }}>{t('cancel')}</button>
          </div>}
        {error && <span role="alert" className="m:text-[12px] m:text-red-800">{error}</span>}
        <span className="m:text-[12px] m:text-gray-600">{t('import reads columns', { name: template.Name, columns: templateColumns(template).join(', ') })}</span>
      </div>}
      {templateActions}
    </div>
  }

  // The template and the file are chosen
  const total = summary?.rows.reduce((sum, r) => sum + r.count - r.existing, 0) ?? 0
  return <div className="m:flex m:flex-col m:gap-3 m:px-3 m:py-3">
    {fileInput}
    <div className="m:flex m:items-center m:gap-2 m:rounded-md m:border m:border-gray-200 m:px-2.5 m:py-2">
      <Icon name={template.Icon ?? 'upload_file'} className="m:w-[18px] m:h-[18px] m:shrink-0 m:text-primary" />
      <span className="m:flex m:flex-col m:flex-1 m:min-w-0"><span className="m:text-[13px] m:font-semibold m:truncate">{template.Name}</span><span className="m:text-[11px] m:text-gray-600">{t('template')}</span></span>
      <button type="button" className={link} aria-label={t('import change template')} onClick={() => { clearFile(); chooseTemplate(undefined) }}>{t('change file')}</button>
    </div>
    <div className="m:flex m:items-center m:gap-2 m:rounded-md m:border m:border-gray-200 m:px-2.5 m:py-2">
      <Icon name={missing.length > 0 ? 'draft' : 'task'} className={'m:w-[18px] m:h-[18px] m:shrink-0 ' + (missing.length > 0 ? 'm:text-red-700' : 'm:text-green-700')} />
      <span className="m:flex m:flex-col m:flex-1 m:min-w-0"><span className="m:text-[13px] m:font-semibold m:truncate">{file.name}</span><span className="m:text-[11px] m:text-gray-600">{t('import rows', { count: file.parsed.records.length })}</span></span>
      <button type="button" className={link} aria-label={t('import change file')} onClick={() => { input.current?.click() }}>{t('change file')}</button>
    </div>

    {missing.length > 0 && <div role="alert" className="m:flex m:flex-col m:gap-2 m:rounded-md m:bg-red-50 m:border m:border-red-200 m:px-3 m:py-2.5 m:text-[12.5px]">
      <span className="m:flex m:items-center m:gap-2 m:font-semibold"><Icon name="block" className="m:w-4 m:h-4 m:text-red-700" />{t('import cannot read', { name: template.Name })}</span>
      <span className="m:flex m:flex-col"><b className="m:text-[12px]">{t('import missing in file')}</b><span>{missing.join(', ')}</span></span>
      <span className="m:flex m:flex-col m:text-gray-600"><span className="m:text-[12px] m:font-semibold">{t('import file has')}</span><span>{file.parsed.columns.join(', ')}</span></span>
      <span>{t('import check template')}</span>
    </div>}

    {missing.length === 0 && questions.length > 0 && <div className="m:flex m:flex-col m:gap-2 m:rounded-md m:border m:border-blue-200 m:bg-blue-50 m:px-3 m:py-2.5">
      {questions.map(q => (
        <div key={q.key} className="m:flex m:flex-col m:gap-1">
          <label htmlFor={'import-' + q.key} className="m:text-[12.5px] m:font-semibold">{q.question}</label>
          <input id={'import-' + q.key} type="text" value={answers[q.key] ?? ''} onChange={(e) => { answer(q.key, e.target.value) }}
            aria-describedby={q.help ? 'import-help-' + q.key : undefined}
            className="m:h-8 m:rounded-md m:border m:border-gray-300 m:bg-white m:px-2 m:text-[13px]" />
          {q.help && <span id={'import-help-' + q.key} className="m:text-[12px] m:text-gray-600">{q.help}</span>}
        </div>
      ))}
    </div>}

    {summary != null && result != null && <>
      {summary.rows.length > 0
        ? <div className="m:flex m:flex-col m:gap-1.5">
          <span className={sectionLabel}>{t('import added to chart')}</span>
          <SummaryList rows={summary.rows} />
        </div>
        : <span className="m:text-[13px] m:text-gray-700">{t('import nothing')}</span>}
      {result.skipped.length > 0 && <Skipped rows={result.skipped} file={file.name} />}
      {summary.newEntities > MANY && <div role="status" className="m:flex m:flex-col m:gap-1 m:rounded-md m:border m:border-orange-200 m:bg-orange-50 m:px-3 m:py-2.5 m:text-[12.5px]">
        <span className="m:flex m:items-center m:gap-2 m:font-semibold"><Icon name="warning" className="m:w-4 m:h-4 m:text-orange-700" />{t('import many title')}</span>
        <span>{t('import many', { count: summary.newEntities })}</span>
      </div>}
      <button type="button" className={primaryButton} disabled={summary.rows.length === 0} onClick={() => { void add(result, summary) }}>
        {summary.newEntities > MANY ? t('import add anyway') : t('import add', { count: total })}
      </button>
    </>}
  </div>
}

export default TemplateImportTool
