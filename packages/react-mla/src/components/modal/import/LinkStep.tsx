// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ImportSource } from '../../../interfaces/configuration'
import configService from '../../../services/configurationService'
import type { ImportFile } from '../../../utils/import/read'
import Icon from '../../common/Icon'
import { field, fieldLabel } from './TemplateFields'
import { EntityMapping, SourceRow, TypeIcon, Unused } from './MapParts'
import { type Draft, type DraftLink, linkWay, sameName, unusedColumns } from './template-draft'

interface Props {
  draft: Draft
  file: ImportFile
  onChange: (link: DraftLink) => void
}

const column = 'm:flex m:flex-col m:gap-3 m:min-w-0 m:rounded-lg m:border m:border-gray-200 m:p-3'
const heading = 'm:flex m:items-center m:gap-2 m:text-[13.5px] m:font-semibold'

// The second step of a template for relations: a thing at each end and the relation between them, all on the same row
export default function LinkStep (props: Props) {
  const { t } = useTranslation()
  const { draft, file } = props
  const link = draft.link
  const config = configService.getLinkConfiguration(link.TypeId)
  // Said when the guide has put the sides the other way, as the relation type goes the other way
  const [swapped, setSwapped] = useState<string>()

  const fromName = configService.getEntityConfiguration(link.From.TypeId)?.Name
  const toName = configService.getEntityConfiguration(link.To.TypeId)?.Name
  const both = fromName != null && toName != null
  const types = both ? configService.getLinkConfigurations().filter(x => linkWay(x, link.From.TypeId, link.To.TypeId) != null) : []

  // The sides change place when the relation type only goes the other way, and the type is cleared when it cannot go between them at all
  function change (next: DraftLink) {
    const type = configService.getLinkConfiguration(next.TypeId)
    if (type == null) {
      setSwapped(undefined)
      props.onChange(next)
      return
    }
    const way = linkWay(type, next.From.TypeId, next.To.TypeId)
    if (way === 'reversed') {
      const from = configService.getEntityConfiguration(next.To.TypeId)?.Name ?? next.To.TypeId
      const to = configService.getEntityConfiguration(next.From.TypeId)?.Name ?? next.From.TypeId
      setSwapped(t('template sides swapped', { link: type.Name, from, to }))
      props.onChange({ ...next, From: next.To, To: next.From })
    } else if (way == null) {
      setSwapped(undefined)
      props.onChange({ ...next, TypeId: '', Properties: {} })
    } else {
      props.onChange(next)
    }
  }

  function chooseType (typeId: string) {
    const chosen = configService.getLinkConfiguration(typeId)
    const properties: Record<string, ImportSource> = {}
    for (const p of chosen?.Properties ?? []) {
      const found = sameName(p.Name, file)
      if (found != null) properties[p.TypeId] = found
    }
    change({ ...link, TypeId: chosen?.TypeId ?? '', Properties: properties })
  }

  function setProperty (id: string, source: ImportSource | undefined) {
    const properties = { ...link.Properties }
    if (source == null) {
      delete properties[id]
    } else {
      properties[id] = source
    }
    props.onChange({ ...link, Properties: properties })
  }

  return <div className="m:flex m:flex-col m:gap-4">
    <div className="m:grid m:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1fr)] m:gap-3">
      <section aria-label={t('template from')} className={column}>
        <span className={heading}><TypeIcon typeId={link.From.TypeId} fallback="category" />{t('template from')}</span>
        <EntityMapping part="From" narrow entity={link.From} file={file} onChange={(e) => { change({ ...link, From: e }) }} />
      </section>

      <section aria-label={t('template between')} className={column + ' m:bg-gray-50'}>
        <span className={heading}><Icon name="remove" className="m:w-5 m:h-5 m:text-primary" />{t('template between')}</span>
        <div className="m:flex m:flex-col m:gap-1">
          <label htmlFor="template-link-type" className={fieldLabel}>{t('template link type')}</label>
          <select id="template-link-type" className={field} disabled={!both} value={link.TypeId} onChange={(e) => { chooseType(e.target.value) }}>
            <option value="">{t('template choose link type')}</option>
            {types.map(x => <option key={x.TypeId} value={x.TypeId}>{x.Name}</option>)}
          </select>
          <span className="m:text-[12px] m:text-gray-600">
            {!both ? t('template choose sides first') : types.length === 0 ? t('template no link types', { from: fromName, to: toName }) : t('template only link types', { from: fromName, to: toName })}
          </span>
        </div>
        {swapped && <span role="status" className="m:flex m:items-start m:gap-1.5 m:rounded-md m:border m:border-blue-200 m:bg-blue-50 m:px-2.5 m:py-2 m:text-[12px]">
          <Icon name="swap_horiz" className="m:w-4 m:h-4 m:shrink-0 m:text-primary" />{swapped}
        </span>}
        {config != null && <div className="m:grid m:grid-cols-[100px_minmax(0,1fr)] m:gap-x-2 m:gap-y-2 m:items-center">
          {config.Properties.map(p => (
            <SourceRow key={p.TypeId} id={'template-Link-' + p.TypeId} label={p.Name} required={p.Required === true} source={link.Properties[p.TypeId]} file={file}
              onChange={(s) => { setProperty(p.TypeId, s) }} />
          ))}
          <SourceRow id="template-Link-DateFrom" label={t('template valid from')} source={link.DateFrom} file={file} onChange={(s) => { props.onChange({ ...link, DateFrom: s }) }} />
          <SourceRow id="template-Link-DateTo" label={t('template valid to')} source={link.DateTo} file={file} onChange={(s) => { props.onChange({ ...link, DateTo: s }) }} />
        </div>}
      </section>

      <section aria-label={t('template to')} className={column}>
        <span className={heading}><TypeIcon typeId={link.To.TypeId} fallback="category" />{t('template to')}</span>
        <EntityMapping part="To" narrow entity={link.To} file={file} onChange={(e) => { change({ ...link, To: e }) }} />
      </section>
    </div>
    <Unused columns={unusedColumns(draft, file)} />
  </div>
}
