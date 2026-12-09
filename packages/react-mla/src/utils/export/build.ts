// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { t } from 'i18next'
import { DateTime } from 'luxon'
import type { IExportColumn, IExportFormat, IExportTemplate, IPropertyConfiguration } from '../../interfaces/configuration'
import type { IBase, IChartBase, IEntity, ILink } from '../../interfaces/data-models'
import configService from '../../services/configurationService'
import { encodeText, writeCsv } from './csv'

// How Alla uppgifter is written, and where a new template starts
export const DEFAULT_FORMAT: IExportFormat = { Type: 'csv', Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',', Date: 'yyyy-MM-dd HH:mm' }

// The values of Columns that come from MLA and not from a property
export const MLA_COLUMNS = ['$Id', '$Label', '$Type'] as const

// The things of one type in the selection
export interface ExportGroup {
  typeId: string
  kind: 'entity' | 'link'
  things: IChartBase[]
}

// One file of the export
export interface ExportFile {
  name: string
  typeId: string
  count: number
  bytes: Uint8Array<ArrayBuffer>
}

// What the entity at one end of a relation is, also when it is not in the chart any longer
export type EntityOf = (id: string, typeId: string) => IBase

// The selection by type, the entities first and then the relations, each in the order they were selected
export function exportGroups (entities: IEntity[], links: ILink[]): ExportGroup[] {
  const groups: ExportGroup[] = []
  function add (thing: IChartBase, kind: ExportGroup['kind']) {
    const group = groups.find(x => x.typeId === thing.TypeId && x.kind === kind)
    if (group != null) {
      group.things.push(thing)
    } else {
      groups.push({ typeId: thing.TypeId, kind, things: [thing] })
    }
  }
  entities.forEach(x => { add(x, 'entity') })
  links.forEach(x => { add(x, 'link') })
  return groups
}

function propertyColumns (typeId: string): IExportColumn[] {
  return configService.getThingConfiguration(typeId).Properties.map(x => ({ Value: x.TypeId, Header: x.Name }))
}

// Alla uppgifter as a template, so that it is written as any other: the id and the properties in the order of the configuration.
// A relation has where it goes from and to, and when it is valid if any of them has a time
export function allTemplate (group: ExportGroup): IExportTemplate {
  const template: IExportTemplate = { Id: '', Name: t('export all'), Description: '', Version: 1, Format: DEFAULT_FORMAT }
  if (group.kind === 'entity') {
    template.Entity = { TypeId: group.typeId, Columns: [{ Value: '$Id', Header: 'Id' }, ...propertyColumns(group.typeId)] }
  } else {
    template.Link = {
      TypeId: group.typeId,
      DateFrom: group.things.some(x => x.DateFrom != null) ? t('export date from') : undefined,
      DateTo: group.things.some(x => x.DateTo != null) ? t('export date to') : undefined,
      Columns: propertyColumns(group.typeId),
      From: { Columns: [{ Value: '$Id', Header: t('from') }, { Value: '$Type', Header: t('export from type') }] },
      To: { Columns: [{ Value: '$Id', Header: t('to') }, { Value: '$Type', Header: t('export to type') }] }
    }
  }
  return template
}

// The headers of the file in their order. For a relation, where it goes from and to comes first and when it is valid last
export function templateHeaders (template: IExportTemplate): string[] {
  if (template.Link != null) {
    const link = template.Link
    return [...link.From.Columns, ...link.To.Columns, ...link.Columns].map(x => x.Header)
      .concat(link.DateFrom != null ? [link.DateFrom] : [], link.DateTo != null ? [link.DateTo] : [])
  }
  return template.Entity?.Columns.map(x => x.Header) ?? []
}

// A value as it is written in the file: an option by its name, yes or no, a date in the format of the template and a number
// with its decimal sign and no spaces between the thousands
export function formatValue (value: string | boolean | number | undefined, config: IPropertyConfiguration | undefined, format: IExportFormat): string {
  if (value == null || value === '') {
    return ''
  }
  switch (config?.FieldType) {
    case 'Select':
      return config.FieldOptions?.find(x => x.Value === value.toString())?.Name ?? value.toString()
    case 'Boolean':
      return value === true || value === 'true' ? t('yes') : t('no')
    case 'Date': {
      const date = DateTime.fromISO(value.toString())
      return date.isValid ? date.toFormat(format.Date) : value.toString()
    }
    case 'Number': {
      const number = Number(value)
      return Number.isFinite(number) ? number.toString().replace('.', format.Decimal) : value.toString()
    }
    default:
      return value.toString()
  }
}

function typeName (thing: IBase): string {
  try {
    return configService.getTypeName(thing)
  } catch {
    return thing.TypeId
  }
}

function cell (thing: IBase, column: IExportColumn, format: IExportFormat): string {
  switch (column.Value) {
    case '$Id': return thing.Id
    case '$Label': return (thing as Partial<IChartBase>).LabelShort ?? ''
    case '$Type': return typeName(thing)
  }
  const property = configService.getProperties(thing).find(x => x.propertyConfiguration.TypeId === column.Value)
  return formatValue(property?.property?.Value, property?.propertyConfiguration, format)
}

function dateCell (date: DateTime | undefined, format: IExportFormat): string {
  return date?.isValid === true ? date.toFormat(format.Date) : ''
}

// The rows of the file, with the headers first when the format has them
export function exportRows (template: IExportTemplate, things: IChartBase[], entityOf: EntityOf): string[][] {
  const format = template.Format
  const rows = things.map(thing => {
    const link = template.Link
    if (link == null) {
      return template.Entity?.Columns.map(x => cell(thing, x, format)) ?? []
    }
    const ends = thing as unknown as ILink
    const from = entityOf(ends.FromEntityId, ends.FromEntityTypeId)
    const to = entityOf(ends.ToEntityId, ends.ToEntityTypeId)
    return [
      ...link.From.Columns.map(x => cell(from, x, format)),
      ...link.To.Columns.map(x => cell(to, x, format)),
      ...link.Columns.map(x => cell(thing, x, format)),
      ...(link.DateFrom != null ? [dateCell(thing.DateFrom, format)] : []),
      ...(link.DateTo != null ? [dateCell(thing.DateTo, format)] : [])
    ]
  })
  return format.Header ? [templateHeaders(template), ...rows] : rows
}

// A name for a file without å, ä, ö and other signs that some systems do not take
function slug (text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

// The file is named as the type, and the template when there is one
export function fileName (typeName: string, template?: string): string {
  return [typeName, template].filter(x => x != null && x !== '').map(x => slug(x ?? '')).filter(x => x !== '').join('-') + '.csv'
}

// More than one file is put in a zip with the date of today
export function zipName (date: DateTime): string {
  return `mla-export-${date.toFormat('yyyy-MM-dd')}.zip`
}

// The file of one type. A template of the configuration or of the user is named in the file name, Alla uppgifter is not
export function exportFile (group: ExportGroup, template: IExportTemplate | undefined, entityOf: EntityOf): ExportFile {
  const used = template ?? allTemplate(group)
  const text = writeCsv(exportRows(used, group.things, entityOf), used.Format.Delimiter)
  return {
    name: fileName(configService.getThingConfiguration(group.typeId).Name, template?.Name),
    typeId: group.typeId,
    count: group.things.length,
    bytes: encodeText(text, used.Format.Encoding)
  }
}

// The templates that belong to a type
export function templatesFor (templates: IExportTemplate[], group: ExportGroup): IExportTemplate[] {
  return templates.filter(x => (group.kind === 'entity' ? x.Entity : x.Link)?.TypeId === group.typeId)
}
