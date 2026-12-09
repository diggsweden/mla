// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useTranslation } from 'react-i18next'
import type { IEventConfiguration, ImportSource } from '../../../interfaces/configuration'
import type { IEventTarget } from '../../../interfaces/configuration/event-operations'
import configService from '../../../services/configurationService'
import viewService from '../../../services/viewService'
import { looksLikeDate } from '../../../utils/import/format'
import type { ImportFile } from '../../../utils/import/read'
import Icon from '../../common/Icon'
import { sectionLabel } from '../../tools/ToolParts'
import { field, fieldLabel } from './FileStep'
import { type Draft, type RowKind, generated, unusedColumns } from './template-draft'

// The column with the same name as a property, as the maker most often has named it so
function sameName (name: string, file: ImportFile): string | undefined {
  return file.columns.find(c => c.trim().toLowerCase() === name.trim().toLowerCase())
}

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
    <label htmlFor={props.id} className="m:text-[13px] m:font-medium m:truncate">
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

// The kinds of rows that the guide can make templates for
const made: RowKind[] = ['Event']

export function KindChoice (props: { kind?: RowKind, onKind: (kind: RowKind) => void }) {
  const { t } = useTranslation()
  return <div className="m:flex m:flex-col m:gap-1.5">
    <span className={sectionLabel}>{t('template what is a row')}</span>
    <div role="radiogroup" aria-label={t('template what is a row')} className="m:grid m:grid-cols-3 m:gap-3">
      {kinds.map(k => {
        const on = props.kind === k.kind
        const enabled = made.includes(k.kind)
        return <button key={k.kind} type="button" role="radio" aria-checked={on} disabled={!enabled} onClick={() => { props.onKind(k.kind) }}
          className={'m:flex m:items-center m:gap-2.5 m:rounded-lg m:px-3 m:py-2.5 m:text-left ' + (on ? 'm:border-2 m:border-primary m:bg-blue-50' : 'm:border m:border-gray-300 m:bg-white') + (enabled ? ' m:cursor-pointer m:hover:border-primary' : ' m:opacity-50 m:cursor-default')}>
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

// The entity types at one end of the generated links, and the properties of the event they are found by
function side (targets: IEventTarget[], config: IEventConfiguration): { icon: string, text: string, by: string } {
  const types = [...new Set(targets.map(x => x.TypeId))]
  const by = [...new Set(targets.map(x => x.PropertyTypeId))]
  return {
    icon: viewService.getView(types[0] ?? '').Icon ?? 'help',
    text: types.map(id => configService.getEntityConfiguration(id)?.Name ?? id).join(' / '),
    by: by.map(id => config.Properties.find(p => p.TypeId === id)?.Name ?? id).join(', ')
  }
}

interface Props {
  draft: Draft
  file: ImportFile
  onChange: (event: Draft['event']) => void
}

// The second step of a template for events: the event type, and where each of its properties is read from
export default function EventStep (props: Props) {
  const { t, i18n } = useTranslation()
  const { draft, file } = props
  const event = draft.event
  const config = configService.getEventConfiguration(event.TypeId)
  const types = configService.getEventConfigurations()

  function chooseType (typeId: string) {
    const chosen = configService.getEventConfiguration(typeId)
    if (chosen == null) {
      props.onChange({ TypeId: '', Properties: {} })
      return
    }
    // The columns with the names of the properties are chosen, and the first column with a date for when it happened
    const properties: Record<string, ImportSource> = {}
    for (const p of chosen.Properties) {
      const column = sameName(p.Name, file)
      if (column != null) properties[p.TypeId] = column
    }
    const first = file.records[0]?.cells ?? []
    const date = file.columns.find((_, i) => looksLikeDate(first[i] ?? ''))
    props.onChange({ TypeId: typeId, Date: event.Date ?? date, Properties: properties })
  }

  function setProperty (id: string, source: ImportSource | undefined) {
    const properties = { ...event.Properties }
    if (source == null) {
      delete properties[id]
    } else {
      properties[id] = source
    }
    props.onChange({ ...event, Properties: properties })
  }

  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' })
  const unused = unusedColumns(draft, file)

  return <div className="m:flex m:flex-col m:gap-4">
    <div className="m:flex m:flex-col m:gap-1 m:max-w-80">
      <label htmlFor="template-event-type" className={fieldLabel}>{t('event type')}</label>
      <select id="template-event-type" className={field} value={event.TypeId} onChange={(e) => { chooseType(e.target.value) }}>
        <option value="">{t('template choose event type')}</option>
        {types.map(x => <option key={x.TypeId} value={x.TypeId}>{x.Name}</option>)}
      </select>
    </div>

    {config != null && <div className="m:grid m:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] m:gap-5">
      <div className="m:grid m:grid-cols-[150px_minmax(0,1fr)] m:gap-x-3 m:gap-y-2 m:items-center m:content-start">
        <span className="m:text-[11.5px] m:font-semibold m:text-gray-600">{t('template property')}</span>
        <span className="m:text-[11.5px] m:font-semibold m:text-gray-600">{t('template read from')}</span>
        <SourceRow id="template-Date" label={t('template when')} required source={event.Date} file={file} onChange={(s) => { props.onChange({ ...event, Date: s }) }} />
        {config.Properties.map(p => (
          <SourceRow key={p.TypeId} id={'template-' + p.TypeId} label={p.Name} required={p.Required === true} source={event.Properties[p.TypeId]} file={file}
            onChange={(s) => { setProperty(p.TypeId, s) }} />
        ))}
      </div>

      <div className="m:flex m:flex-col m:gap-4">
        {config.Generate.length > 0 && <div className="m:flex m:flex-col m:gap-2 m:rounded-lg m:border m:border-gray-200 m:bg-gray-50 m:p-3">
          <span className={sectionLabel}>{t('template gives', { name: config.Name })}</span>
          {generated(config, event.Properties).map(g => {
            const from = side(g.op.LinkFrom, config)
            const to = side(g.op.LinkTo, config)
            const linkName = configService.getLinkConfiguration(g.op.TypeId)?.Name ?? g.op.TypeId
            return <div key={g.op.TypeId} className={'m:flex m:flex-col m:gap-1 ' + (g.active ? '' : 'm:opacity-60')}>
              <span className="m:flex m:flex-wrap m:items-center m:gap-1.5 m:text-[12.5px]">
                <span className="m:inline-flex m:items-center m:gap-1 m:rounded-full m:border m:border-gray-300 m:bg-white m:px-2 m:py-0.5"><Icon name={from.icon} className="m:w-4 m:h-4 m:text-primary" />{from.text}<span className="m:text-gray-600">· {from.by}</span></span>
                <Icon name="arrow_forward" className="m:w-4 m:h-4 m:text-gray-600" />
                <span className="m:inline-flex m:items-center m:gap-1 m:rounded-full m:border m:border-gray-300 m:bg-white m:px-2 m:py-0.5"><Icon name={to.icon} className="m:w-4 m:h-4 m:text-primary" />{to.text}<span className="m:text-gray-600">· {to.by}</span></span>
              </span>
              <span className="m:text-[12px] m:text-gray-700">
                {g.op.Properties.length > 0 ? t('template link with', { name: linkName, properties: list.format(g.op.Properties.map(p => p.Name)) }) : linkName}
              </span>
              {!g.active && <span className="m:text-[12px] m:text-gray-700">{t('template needs', { properties: list.format(g.missing) })}</span>}
            </div>
          })}
          <span className="m:text-[12px] m:text-gray-600">{t('template generate info')}</span>
          {!generated(config, event.Properties).some(g => g.active) && <span role="alert" className="m:text-[12px] m:font-semibold m:text-red-800">{t('template nothing generated')}</span>}
        </div>}

        {unused.length > 0 && <div className="m:flex m:flex-col m:gap-1">
          <span className={sectionLabel}>{t('template unused')}</span>
          <span className="m:text-[13px] m:text-gray-700">{unused.join(', ')}</span>
        </div>}
      </div>
    </div>}
  </div>
}
