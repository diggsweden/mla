// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useTranslation } from 'react-i18next'
import type { IImportEntity, ImportSource } from '../../../interfaces/configuration'
import configService from '../../../services/configurationService'
import viewService from '../../../services/viewService'
import type { ImportFile } from '../../../utils/import/read'
import Icon from '../../common/Icon'
import { sectionLabel } from '../../tools/ToolParts'
import { field, fieldLabel } from './TemplateFields'
import { type RowKind, emptyEntity, sameName } from './template-draft'

function encode (source: ImportSource | undefined): string {
  if (source == null) return ''
  if (typeof source === 'string') return 'column:' + source
  return 'Value' in source ? '#value' : '#ask'
}

function decode (value: string, current: ImportSource | undefined): ImportSource | undefined {
  if (value.startsWith('column:')) return value.substring('column:'.length)
  if (value === '#value') return typeof current === 'object' && 'Value' in current ? current : { Value: '' }
  if (value === '#ask') return typeof current === 'object' && 'Ask' in current ? current : { Ask: '', Help: '' }
  return undefined
}

interface SourceProps {
  id: string
  // A third cell after the source, such as whether the property is part of the id
  extra?: React.ReactNode
  label: string
  required?: boolean
  source: ImportSource | undefined
  file: ImportFile
  onChange: (source: ImportSource | undefined) => void
}

// Where a property is read from: a column of the file, shown with its value on the first row, or a value, a question or nothing
export function SourceRow (props: SourceProps) {
  const { t } = useTranslation()
  const { source, file } = props
  const first = file.records[0]?.cells ?? []

  return <>
    <label htmlFor={props.id} title={props.label} className="m:text-[13px] m:font-medium m:truncate">
      {props.label}{props.required && <span aria-hidden="true" className="m:ml-0.5 m:font-bold m:text-red-700">*</span>}
    </label>
    <select id={props.id} aria-required={props.required} className={field} value={encode(source)} onChange={(e) => { props.onChange(decode(e.target.value, source)) }}>
      <optgroup label={t('template columns in file')}>
        {file.columns.map((c, i) => <option key={c} value={'column:' + c}>{c}{first[i] ? ' · ' + first[i] : ''}</option>)}
      </optgroup>
      <optgroup label={t('template other')}>
        <option value="#value">{t('template fixed value')}…</option>
        <option value="#ask">{t('template ask user')}</option>
        <option value="">{t('template not in file')}</option>
      </optgroup>
    </select>
    {props.extra}
    {typeof source === 'object' && 'Value' in source && <div className="m:col-start-2 m:flex m:flex-col m:gap-1">
      <label className={fieldLabel} htmlFor={props.id + '-value'}>{t('value')}</label>
      <input id={props.id + '-value'} type="text" className={field} value={source.Value} onChange={(e) => { props.onChange({ Value: e.target.value }) }} />
    </div>}
    {typeof source === 'object' && 'Ask' in source && <div className="m:col-start-2 m:flex m:flex-col m:gap-1.5 m:rounded-md m:bg-blue-50 m:border m:border-blue-200 m:px-3 m:py-2">
      <label className={fieldLabel} htmlFor={props.id + '-ask'}>{t('template question')}</label>
      <input id={props.id + '-ask'} type="text" className={field} value={source.Ask} onChange={(e) => { props.onChange({ ...source, Ask: e.target.value }) }} />
      <label className={fieldLabel} htmlFor={props.id + '-help'}>{t('template question help')}</label>
      <input id={props.id + '-help'} type="text" className={field} value={source.Help ?? ''} onChange={(e) => { props.onChange({ ...source, Help: e.target.value }) }} />
      <span className="m:text-[12px] m:text-gray-600">{t('template asked once')}</span>
    </div>}
  </>
}

const kinds: Array<{ kind: RowKind, icon: string }> = [
  { kind: 'Entity', icon: 'category' },
  { kind: 'Event', icon: 'schedule' },
  { kind: 'Link', icon: 'trending_flat' }
]

export function KindChoice (props: { kind?: RowKind, onKind: (kind: RowKind) => void }) {
  const { t } = useTranslation()
  return <div className="m:flex m:flex-col m:gap-1.5">
    <span className={sectionLabel}>{t('template what is a row')}</span>
    <div role="radiogroup" aria-label={t('template what is a row')} className="m:grid m:grid-cols-3 m:gap-3">
      {kinds.map(k => {
        const on = props.kind === k.kind
        return <button key={k.kind} type="button" role="radio" aria-checked={on} onClick={() => { props.onKind(k.kind) }}
          className={'m:flex m:items-center m:gap-2.5 m:rounded-lg m:px-3 m:py-2.5 m:text-left m:cursor-pointer m:hover:border-primary ' + (on ? 'm:border-2 m:border-primary m:bg-blue-50' : 'm:border m:border-gray-300 m:bg-white')}>
          <Icon name={k.icon} className="m:w-5 m:h-5 m:shrink-0 m:text-primary" />
          <span className="m:flex m:flex-col">
            <span className="m:text-[13px] m:font-semibold">{t('template kind ' + k.kind)}</span>
            <span className="m:text-[12px] m:text-gray-600">{t('template kind ' + k.kind + ' info')}</span>
          </span>
        </button>
      })}
    </div>
  </div>
}

// The columns that no part of the template reads, which the maker may have missed
export function Unused (props: { columns: string[] }) {
  const { t } = useTranslation()
  if (props.columns.length === 0) return null
  return <div className="m:flex m:flex-col m:gap-1">
    <span className={sectionLabel}>{t('template unused')}</span>
    <span className="m:text-[13px] m:text-gray-700">{props.columns.join(', ')}</span>
  </div>
}

interface EntityProps {
  // Which part of the template the thing is, so that the fields of the two sides of a relation have their own ids
  part: 'Entity' | 'From' | 'To'
  entity: IImportEntity
  file: ImportFile
  onChange: (entity: IImportEntity) => void
  // Narrower, for the sides of a relation
  narrow?: boolean
}

// A thing on each row: its type, where its properties are read from, and which of them make its id
export function EntityMapping (props: EntityProps) {
  const { t, i18n } = useTranslation()
  const { entity, file, part } = props
  const config = configService.getEntityConfiguration(entity.TypeId)
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' })

  // The columns with the names of the properties are chosen, and the first property of the type is the id when it is in the file
  function chooseType (typeId: string) {
    const chosen = configService.getEntityConfiguration(typeId)
    if (chosen == null) {
      props.onChange(emptyEntity())
      return
    }
    const properties: Record<string, ImportSource> = {}
    for (const p of chosen.Properties) {
      const column = sameName(p.Name, file)
      if (column != null) properties[p.TypeId] = column
    }
    const first = chosen.Properties[0]?.TypeId
    props.onChange({ TypeId: typeId, Id: first != null && properties[first] != null ? [first] : [], Properties: properties })
  }

  function setProperty (id: string, source: ImportSource | undefined) {
    const properties = { ...entity.Properties }
    if (source == null) {
      delete properties[id]
    } else {
      properties[id] = source
    }
    props.onChange({ ...entity, Properties: properties, Id: source == null ? entity.Id.filter(x => x !== id) : entity.Id })
  }

  function toggleId (id: string) {
    props.onChange({ ...entity, Id: entity.Id.includes(id) ? entity.Id.filter(x => x !== id) : [...entity.Id, id] })
  }

  const ids = config?.Properties.filter(p => entity.Id.includes(p.TypeId)).map(p => p.Name) ?? []

  return <div className="m:flex m:flex-col m:gap-3">
    <div className="m:flex m:flex-col m:gap-1 m:max-w-80">
      <label htmlFor={'template-' + part + '-type'} className={fieldLabel}>{t('template type')}</label>
      <select id={'template-' + part + '-type'} className={field} value={entity.TypeId} onChange={(e) => { chooseType(e.target.value) }}>
        <option value="">{t('template choose type')}</option>
        {configService.getEntityConfigurations().map(x => <option key={x.TypeId} value={x.TypeId}>{x.Name}</option>)}
      </select>
    </div>

    {config != null && <>
      <div className={'m:grid m:gap-x-2 m:gap-y-2 m:items-center m:content-start ' + (props.narrow ? 'm:grid-cols-[100px_minmax(0,1fr)_auto]' : 'm:grid-cols-[150px_minmax(0,1fr)_auto]')}>
        <span className="m:text-[11.5px] m:font-semibold m:text-gray-600">{t('template property')}</span>
        <span className="m:text-[11.5px] m:font-semibold m:text-gray-600">{t('template read from')}</span>
        <span className="m:text-[11.5px] m:font-semibold m:text-gray-600">{t('template id')}</span>
        {config.Properties.map(p => {
          const on = entity.Id.includes(p.TypeId)
          const source = entity.Properties[p.TypeId]
          return <SourceRow key={p.TypeId} id={'template-' + part + '-' + p.TypeId} label={p.Name} required={p.Required === true} source={source} file={file}
            onChange={(s) => { setProperty(p.TypeId, s) }}
            extra={<button type="button" aria-pressed={on} aria-label={t('template id of', { name: p.Name })} disabled={source == null} onClick={() => { toggleId(p.TypeId) }}
              className={'m:h-6 m:w-9 m:rounded m:border m:text-[11px] m:font-bold m:cursor-pointer m:disabled:cursor-default ' + (on ? 'm:border-orange-300 m:bg-orange-50 m:text-orange-900' : 'm:border-gray-200 m:text-gray-400 m:enabled:hover:border-gray-400')}>
              {t('template id')}
            </button>} />
        })}
      </div>
      {ids.length > 0
        ? <span className="m:text-[12px] m:text-gray-600">{t('template same when', { type: config.Name.toLowerCase(), properties: list.format(ids) })}</span>
        : <span role="alert" className="m:flex m:items-start m:gap-1.5 m:text-[12px] m:font-semibold m:text-red-800">
          <Icon name="error" className="m:w-4 m:h-4 m:shrink-0 m:text-red-700" />{t('template no id', { type: config.Name })}
        </span>}
    </>}
  </div>
}

// The icon of an entity type, for the heading of a side
export function TypeIcon (props: { typeId: string, fallback: string }) {
  const view = props.typeId ? viewService.getView(props.typeId) : undefined
  return <Icon name={view?.Icon ?? props.fallback} color={view?.Color} className="m:w-5 m:h-5 m:shrink-0 m:text-primary" />
}
