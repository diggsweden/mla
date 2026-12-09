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
import { field, fieldLabel } from './TemplateFields'
import { SourceRow, Unused } from './MapParts'
import { type Draft, generated, sameName, unusedColumns } from './template-draft'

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

        <Unused columns={unusedColumns(draft, file)} />
      </div>
    </div>}
  </div>
}
