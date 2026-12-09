// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IImportFormat, IImportTemplate } from '../../../interfaces/configuration'
import useImportStore from '../../../store/import-store'
import { dateProblem, guessDateFormat, guessDelimiter } from '../../../utils/import/format'
import { download } from '../../../utils/import/download'
import { templateFile } from '../../../utils/import/own-templates'
import { readCsvFile } from '../../../utils/import/read'
import { generateUUID } from '../../../utils/utils'
import Icon from '../../common/Icon'
import Modal from '../../common/Modal'
import EntityStep from './EntityStep'
import EventStep from './EventStep'
import LinkStep from './LinkStep'
import { KindChoice } from './MapParts'
import FileStep from './FileStep'
import TrialStep from './TrialStep'
import { type Draft, draftReady, draftTemplate, newDraft, templateDraft } from './template-draft'

const main = 'm:h-8 m:min-w-20 m:whitespace-nowrap m:px-4 m:rounded-sm m:bg-primary m:text-white m:text-[14px] m:font-medium m:cursor-pointer m:enabled:hover:brightness-110 m:disabled:opacity-50 m:disabled:cursor-default'
const plain = 'm:h-8 m:min-w-20 m:whitespace-nowrap m:px-4 m:rounded-sm m:bg-gray-200 m:text-gray-900 m:text-[14px] m:font-medium m:cursor-pointer m:hover:bg-gray-300'
const outlined = 'm:h-8 m:px-3 m:inline-flex m:items-center m:gap-1.5 m:rounded-md m:border m:border-gray-300 m:bg-white m:text-blue-800 m:text-[13px] m:font-medium m:cursor-pointer m:hover:bg-gray-50 m:disabled:opacity-50'

interface Props {
  onClose: () => void
  // A template of this browser to change, and the file it did not fit
  template?: IImportTemplate
  sample?: { name: string, text: string }
}

// Makes an import template in three steps: the file and how it is written, what a row is, and a trial with the name of the template.
// Changes a template in the same steps, filled in
export default function NewTemplateDialog (props: Props) {
  const { t } = useTranslation()
  const editing = props.template != null
  const [draft, setDraft] = useState<Draft>(() => {
    if (props.template == null) return newDraft(generateUUID())
    const sample = props.sample ? { name: props.sample.name, size: props.sample.text.length, text: props.sample.text } : undefined
    return templateDraft(props.template, sample)
  })
  // What the template was when the guide opened, to know whether anything has changed
  const [initial] = useState(() => JSON.stringify(draftTemplate(draft)))
  const [step, setStep] = useState(0)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()

  const template = useMemo(() => draftTemplate(draft), [draft])
  const file = useMemo(() => draft.sample ? readCsvFile(draft.sample.text, template) : undefined, [draft.sample, template])
  const problem = useMemo(() => file ? dateProblem(file, draft.format) : undefined, [file, draft.format])

  // The file is read with the encoding of the template, and read again when it is changed
  function read (blob: Blob, name: string, encoding: string, first: boolean) {
    setError(undefined)
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result
      if (typeof text !== 'string') return
      setDraft(d => {
        // The format of a template that is changed is kept as it is
        const guess = first && !editing
        const format = guess ? { ...d.format, Delimiter: guessDelimiter(text) } : d.format
        const parsed = readCsvFile(text, { ...template, Format: format })
        return { ...d, sample: { name, size: blob.size, blob, text }, format: guess ? { ...format, Date: guessDateFormat(parsed, format.Date) } : format }
      })
    }
    reader.onerror = () => { setError(t('import could not read file')) }
    reader.readAsText(blob, encoding)
  }

  function setFormat (changes: Partial<IImportFormat>) {
    setDraft(d => ({ ...d, format: { ...d.format, ...changes } }))
    if (changes.Encoding != null && draft.sample?.blob != null) {
      read(draft.sample.blob, draft.sample.name, changes.Encoding, false)
    }
  }

  const ready = [
    file != null && file.records.length > 0 && problem == null,
    file != null && draftReady(draft, file),
    draft.name.trim() !== ''
  ]

  // Closing in the middle asks first, unless nothing has been chosen
  function close () {
    if (draft.sample != null || JSON.stringify(template) !== initial) {
      setAsking(true)
    } else {
      props.onClose()
    }
  }

  function save () {
    useImportStore.getState().saveTemplate(template)
    props.onClose()
  }

  const steps = [t('template step file'), t('template step map'), t('template step try')]
  const notes = [t('template note file'), t('template note map'), '']

  return <Modal show title={editing ? t('import edit template') : t('import new template')} mode="save" wide fitScreen className="m:max-w-[1120px]" onNegative={close} onEscape={close}>
    <ol className="m:flex m:gap-1 m:px-6 m:py-3 m:border-b m:border-gray-200">
      {steps.map((name, i) => (
        <li key={name} aria-current={i === step ? 'step' : undefined}
          className={'m:flex m:items-center m:gap-1.5 m:rounded-full m:py-1 m:pl-1 m:pr-2.5 m:text-[12.5px] ' + (i === step ? 'm:bg-blue-50 m:font-semibold m:text-gray-900' : 'm:text-gray-600')}>
          <span className={'m:inline-flex m:items-center m:justify-center m:w-5 m:h-5 m:rounded-full m:text-[11px] m:font-semibold ' +
            (i === step ? 'm:bg-primary m:text-white' : i < step ? 'm:bg-green-100 m:text-green-800' : 'm:border m:border-gray-300')}>
            {i < step ? <Icon name="check" className="m:w-3.5 m:h-3.5" /> : i + 1}
          </span>
          {name}
        </li>
      ))}
    </ol>

    <div className="m:relative m:min-h-0 m:flex-1 m:flex m:flex-col">
      <div className="m:overflow-y-auto m:px-6 m:py-4 m:flex m:flex-col m:gap-4" style={{ height: 'min(620px, calc(92vh - 190px))' }}>
        {error && <span role="alert" className="m:text-[13px] m:text-red-800">{error}</span>}
        {step === 0 && <FileStep sample={draft.sample} format={draft.format} file={file} problem={problem}
          onFile={(f) => { read(f, f.name, draft.format.Encoding, true) }} onFormat={setFormat} />}
        {step === 1 && file != null && <>
          <KindChoice kind={draft.kind} onKind={(kind) => { setDraft(d => ({ ...d, kind })) }} />
          {draft.kind === 'Entity' && <EntityStep draft={draft} file={file} onChange={(entity) => { setDraft(d => ({ ...d, entity })) }} />}
          {draft.kind === 'Link' && <LinkStep draft={draft} file={file} onChange={(link) => { setDraft(d => ({ ...d, link })) }} />}
          {draft.kind === 'Event' && <EventStep draft={draft} file={file} onChange={(event) => { setDraft(d => ({ ...d, event })) }} />}
        </>}
        {step === 2 && file != null && <TrialStep draft={draft} template={template} file={file} onChange={(changes) => { setDraft(d => ({ ...d, ...changes })) }} />}
      </div>

      <div className="m:flex m:items-center m:gap-2 m:px-4 m:py-3 m:border-t m:border-gray-200">
        <button type="button" className={plain} onClick={close}>{t('cancel')}</button>
        <span className="m:flex-1 m:px-2 m:text-[12px] m:text-gray-600">{notes[step]}</span>
        {step > 0 && <button type="button" className={plain} onClick={() => { setStep(step - 1) }}>{t('go back')}</button>}
        {step < 2 && <button type="button" className={main} disabled={!ready[step]} onClick={() => { setStep(step + 1) }}>{t('next')}</button>}
        {step === 2 && <>
          <button type="button" className={outlined} disabled={!ready[2]} onClick={() => { download(draft.name.trim() + '.json', templateFile(template), 'application/json') }}>
            <Icon name="download" className="m:w-4 m:h-4" />{t('save as file')}
          </button>
          <button type="button" className={main} disabled={!ready[2]} onClick={save}>{t('save')}</button>
        </>}
      </div>

      {asking && <div className="m:absolute m:inset-0 m:flex m:items-center m:justify-center m:bg-white/70">
        <div role="alertdialog" aria-modal="true" aria-labelledby="template-close-title" aria-describedby="template-close-text"
          className="m:flex m:flex-col m:gap-3 m:w-[480px] m:max-w-full m:rounded-md m:border m:border-gray-200 m:bg-white m:p-5 m:shadow-xl">
          <span id="template-close-title" className="m:text-[16px] m:font-semibold">{t('template close title', { name: editing ? t('import edit template') : t('import new template') })}</span>
          <span id="template-close-text" className="m:text-[13px] m:text-gray-700">{t('template close text')}</span>
          <span className="m:flex m:justify-end m:gap-2">
            <button type="button" className={plain} onClick={props.onClose}>{t('template close anyway')}</button>
            <button type="button" className={main} autoFocus onClick={() => { setAsking(false) }}>{t('template keep going')}</button>
          </span>
        </div>
      </div>}
    </div>
  </Modal>
}
