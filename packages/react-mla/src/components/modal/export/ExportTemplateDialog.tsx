// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IExportTemplate } from '../../../interfaces/configuration'
import type { ILink } from '../../../interfaces/data-models'
import configService from '../../../services/configurationService'
import useExportStore, { entityOf } from '../../../store/export-store'
import useMainStore from '../../../store/main-store'
import { exportRows, templateHeaders } from '../../../utils/export/build'
import { download } from '../../../utils/import/download'
import { templateFile } from '../../../utils/import/own-templates'
import { generateUUID } from '../../../utils/utils'
import Icon from '../../common/Icon'
import Modal from '../../common/Modal'
import { sectionLabel } from '../../tools/ToolParts'
import { FormatFields, IconField, field, fieldLabel } from '../import/TemplateFields'
import ColumnList from './ColumnList'
import { type ExportDraft, type ExportKind, endTypes, exportDraftTemplate, exportTypes, hasColumns, newExportDraft, templateExportDraft, typeDraft } from './export-draft'

const main = 'm:h-8 m:min-w-20 m:whitespace-nowrap m:px-4 m:rounded-sm m:bg-primary m:text-white m:text-[14px] m:font-medium m:cursor-pointer m:enabled:hover:brightness-110 m:disabled:opacity-50 m:disabled:cursor-default'
const plain = 'm:h-8 m:min-w-20 m:whitespace-nowrap m:px-4 m:rounded-sm m:bg-gray-200 m:text-gray-900 m:text-[14px] m:font-medium m:cursor-pointer m:hover:bg-gray-300'
const outlined = 'm:h-8 m:px-3 m:inline-flex m:items-center m:gap-1.5 m:rounded-md m:border m:border-gray-300 m:bg-white m:text-blue-800 m:text-[13px] m:font-medium m:cursor-pointer m:hover:bg-gray-50 m:disabled:opacity-50'

// The rows of the preview
const PREVIEW = 4
// The encodings the export writes
const ENCODINGS = ['utf-8', 'windows-1252', 'iso-8859-1'] as const

interface Props {
  onClose: () => void
  // A template of this browser to change
  template?: IExportTemplate
  // The type of a new template, when it is made for a type of the panel
  type?: { typeId: string, kind: ExportKind }
}

// Makes an export template for a type on one page: which columns, in which order and with which headers, and how the file is
// written, with the selected things of the type as a preview. Changes a template of this browser in the same way, filled in
export default function ExportTemplateDialog (props: Props) {
  const { t } = useTranslation()
  const editing = props.template != null
  const entities = useMainStore(s => s.selectedEntities)
  const links = useMainStore(s => s.selectedLinks)
  const types = useMemo(() => exportTypes(), [])
  const [draft, setDraft] = useState<ExportDraft>(() => props.template != null
    ? templateExportDraft(props.template, links)
    : newExportDraft(generateUUID(), props.type ?? types[0], links))
  // What the template was when the dialog opened, to know whether anything has changed
  const [initial] = useState(() => JSON.stringify(exportDraftTemplate(draft)))
  const [asking, setAsking] = useState(false)

  const template = useMemo(() => exportDraftTemplate(draft), [draft])
  const typeName = configService.getThingConfiguration(draft.typeId).Name
  const selected = useMemo(() => (draft.kind === 'entity' ? entities : links).filter(x => x.TypeId === draft.typeId), [draft.kind, draft.typeId, entities, links])
  const preview = useMemo(() => {
    const rows = exportRows({ ...template, Format: { ...template.Format, Header: false } }, selected.slice(0, PREVIEW), entityOf)
    return { headers: templateHeaders(template), rows }
  }, [template, selected])
  const ready = draft.name.trim() !== '' && hasColumns(draft)

  function change (changes: Partial<ExportDraft>) {
    setDraft(d => ({ ...d, ...changes }))
  }

  function chooseType (value: string) {
    const type = types.find(x => x.kind + ':' + x.typeId === value)
    if (type != null) {
      setDraft(d => typeDraft(d, type.typeId, type.kind, links))
    }
  }

  // Closing with changes asks first
  function close () {
    if (JSON.stringify(template) !== initial) {
      setAsking(true)
    } else {
      props.onClose()
    }
  }

  function save () {
    useExportStore.getState().saveTemplate(template)
    props.onClose()
  }

  const title = editing ? t('export edit template') : t('export new template')
  return <Modal show title={title} mode="save" wide fitScreen className="m:max-w-[880px]" onNegative={close} onEscape={close}>
    <div className="m:relative m:min-h-0 m:flex-1 m:flex m:flex-col">
      <div className="m:overflow-y-auto m:px-6 m:py-4 m:flex m:flex-col m:gap-5" style={{ height: 'min(680px, calc(92vh - 140px))' }}>
        <div className="m:grid m:grid-cols-2 m:gap-x-4 m:gap-y-3">
          <div className="m:flex m:flex-col m:gap-1">
            <label htmlFor="export-template-type" className={fieldLabel}>{t('template type')}</label>
            <select id="export-template-type" className={field} value={draft.kind + ':' + draft.typeId} disabled={editing}
              onChange={(e) => { chooseType(e.target.value) }}>
              <optgroup label={t('export entity types')}>
                {types.filter(x => x.kind === 'entity').map(x => <option key={x.typeId} value={'entity:' + x.typeId}>{x.name}</option>)}
              </optgroup>
              <optgroup label={t('export link types')}>
                {types.filter(x => x.kind === 'link').map(x => <option key={x.typeId} value={'link:' + x.typeId}>{x.name}</option>)}
              </optgroup>
            </select>
          </div>
          <div className="m:flex m:flex-col m:gap-1">
            <label htmlFor="export-template-name" className={fieldLabel}>{t('template name')}<span aria-hidden="true" className="m:ml-0.5 m:font-bold m:text-red-700">*</span></label>
            <input id="export-template-name" type="text" aria-required="true" className={field} value={draft.name} onChange={(e) => { change({ name: e.target.value }) }} />
          </div>
          <IconField icon={draft.icon} fallback="download" onIcon={(icon) => { change({ icon }) }} />
          <div className="m:flex m:flex-col m:gap-1">
            <label htmlFor="export-template-description" className={fieldLabel}>{t('template description')}</label>
            <textarea id="export-template-description" rows={2} className={field + ' m:h-auto m:py-1.5'} value={draft.description} onChange={(e) => { change({ description: e.target.value }) }} />
          </div>
        </div>

        <section aria-labelledby="export-columns" className="m:flex m:flex-col m:gap-1">
          <span id="export-columns" className={sectionLabel}>{t('export columns')}</span>
          <div className="m:grid m:grid-cols-[24px_20px_minmax(0,1fr)_minmax(0,1fr)] m:gap-2 m:px-1 m:text-[12px] m:font-semibold m:text-gray-600">
            <span /><span /><span>{t('export column')}</span><span>{t('export header in file')}</span>
          </div>
          <div className="m:rounded-md m:border m:border-gray-200 m:px-1 m:py-1">
            {draft.kind === 'entity'
              ? <ColumnList id="export-entity" rows={draft.columns} onChange={(columns) => { change({ columns }) }} />
              : <>
                <ColumnList id="export-from" title={t('export from end', { name: endName(draft, 'from', links) })} rows={draft.from} onChange={(from) => { change({ from }) }} />
                <ColumnList id="export-to" title={t('export to end', { name: endName(draft, 'to', links) })} rows={draft.to} onChange={(to) => { change({ to }) }} />
                <ColumnList id="export-link" title={t('export the link')} rows={draft.columns} onChange={(columns) => { change({ columns }) }} />
                <ul className="m:flex m:flex-col">
                  {(['dateFrom', 'dateTo'] as const).map(key => {
                    const date = draft[key]
                    const name = key === 'dateFrom' ? t('export date from') : t('export date to')
                    return <li key={key} className="m:grid m:grid-cols-[24px_20px_minmax(0,1fr)_minmax(0,1fr)] m:items-center m:gap-2 m:px-1 m:py-1">
                      <span />
                      <input id={'export-' + key} type="checkbox" checked={date.on} className="m:h-4 m:w-4 m:accent-primary"
                        onChange={(e) => { change({ [key]: { ...date, on: e.target.checked } }) }} />
                      <label htmlFor={'export-' + key} className="m:text-[13px] m:cursor-pointer">{name}</label>
                      {date.on
                        ? <input type="text" aria-label={t('export header of', { name })} value={date.header}
                          onChange={(e) => { change({ [key]: { ...date, header: e.target.value } }) }}
                          className="m:h-7 m:w-full m:rounded-md m:border m:border-gray-300 m:bg-white m:px-2 m:text-[13px]" />
                        : <span />}
                    </li>
                  })}
                </ul>
              </>}
          </div>
          <span className="m:text-[12px] m:text-gray-600">{draft.kind === 'entity' ? t('export columns help') : t('export columns help link')}</span>
        </section>

        <section aria-labelledby="export-format" className="m:flex m:flex-col m:gap-2">
          <span id="export-format" className={sectionLabel}>{t('export format')}</span>
          <FormatFields format={draft.format} encodings={ENCODINGS} id="export-template" onFormat={(format) => { change({ format: { ...draft.format, ...format } }) }} />
        </section>

        <section aria-labelledby="export-preview" className="m:flex m:flex-col m:gap-1.5">
          <span id="export-preview" className={sectionLabel}>{t('preview')} <span className="m:normal-case m:font-normal m:tracking-normal">· {
            selected.length === 0 ? t('export preview none', { name: typeName }) : t('export preview of', { count: Math.min(PREVIEW, selected.length), total: selected.length })
          }</span></span>
          <div className="m:overflow-x-auto m:rounded-md m:border m:border-gray-200">
            <table className="m:w-full m:border-collapse m:text-[12px]">
              <thead><tr>{preview.headers.map((x, i) => <th key={i} scope="col" className="m:px-2 m:py-1.5 m:text-left m:font-semibold m:whitespace-nowrap m:border-b m:border-gray-200 m:bg-gray-50">{x}</th>)}</tr></thead>
              <tbody>
                {(preview.rows.length > 0 ? preview.rows : [[], [], []]).map((row, r) => <tr key={r}>
                  {preview.headers.map((_, i) => <td key={i} className="m:h-7 m:px-2 m:py-1 m:whitespace-nowrap m:border-b m:last:border-b-0 m:border-gray-100">{row[i] ?? ''}</td>)}
                </tr>)}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="m:flex m:items-center m:gap-2 m:px-4 m:py-3 m:border-t m:border-gray-200">
        <button type="button" className={plain} onClick={close}>{t('cancel')}</button>
        <span className="m:flex-1 m:px-2 m:text-[12px] m:text-gray-600">{t('export template saved where', { name: typeName })}</span>
        <button type="button" className={outlined} disabled={!ready} onClick={() => { download(draft.name.trim() + '.json', templateFile(template, 'export'), 'application/json') }}>
          <Icon name="download" className="m:w-4 m:h-4" />{t('save as file')}
        </button>
        <button type="button" className={main} disabled={!ready} onClick={save}>{t('save')}</button>
      </div>

      {asking && <div className="m:absolute m:inset-0 m:flex m:items-center m:justify-center m:bg-white/70">
        <div role="alertdialog" aria-modal="true" aria-labelledby="export-close-title" aria-describedby="export-close-text"
          className="m:flex m:flex-col m:gap-3 m:w-[480px] m:max-w-full m:rounded-md m:border m:border-gray-200 m:bg-white m:p-5 m:shadow-xl">
          <span id="export-close-title" className="m:text-[16px] m:font-semibold">{t('template close title', { name: title })}</span>
          <span id="export-close-text" className="m:text-[13px] m:text-gray-700">{t('template close text')}</span>
          <span className="m:flex m:justify-end m:gap-2">
            <button type="button" className={plain} onClick={props.onClose}>{t('template close anyway')}</button>
            <button type="button" className={main} autoFocus onClick={() => { setAsking(false) }}>{t('template keep going')}</button>
          </span>
        </div>
      </div>}
    </div>
  </Modal>
}

// The names of the types at an end of the relation
function endName (draft: ExportDraft, side: 'from' | 'to', links: ILink[]): string {
  return endTypes(draft.typeId, side, links).map(x => configService.getEntityConfiguration(x)?.Name ?? x).join(', ')
}
