// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { t } from 'i18next'
import type { IExportColumn, IExportTemplate, IPropertyConfiguration } from '../../../interfaces/configuration'
import type { ILink } from '../../../interfaces/data-models'
import configService from '../../../services/configurationService'
import { DEFAULT_FORMAT } from '../../../utils/export/build'
import { compareWildcard } from '../../../utils/utils'

// A column that can be in the file: a property or a field of MLA, whether it is in the file and its header there
export interface ColumnRow {
  value: string
  name: string
  mla: boolean
  on: boolean
  header: string
}

export type ExportKind = 'entity' | 'link'

export interface ExportDraft {
  id: string
  name: string
  icon?: string
  description: string
  format: IExportTemplate['Format']
  kind: ExportKind
  typeId: string
  // The entity, or the relation itself
  columns: ColumnRow[]
  from: ColumnRow[]
  to: ColumnRow[]
  dateFrom: { on: boolean, header: string }
  dateTo: { on: boolean, header: string }
}

// The types a template can be for: the entity types and then the relation types, without those MLA keeps for itself
export function exportTypes (): Array<{ typeId: string, kind: ExportKind, name: string }> {
  return [
    ...configService.getEntityConfigurations().map(x => ({ typeId: x.TypeId, kind: 'entity' as const, name: x.Name })),
    ...configService.getLinkConfigurations().map(x => ({ typeId: x.TypeId, kind: 'link' as const, name: x.Name }))
  ]
}

function mlaRows (): ColumnRow[] {
  return [
    { value: '$Id', name: 'Id', mla: true, on: false, header: 'Id' },
    { value: '$Label', name: t('export label'), mla: true, on: false, header: t('export label') },
    { value: '$Type', name: t('export type'), mla: true, on: false, header: t('export type') }
  ]
}

function propertyRows (properties: IPropertyConfiguration[], on: boolean): ColumnRow[] {
  return properties.map(x => ({ value: x.TypeId, name: x.Name, mla: false, on, header: x.Name }))
}

// The entity types at one end of a relation: those of the selected relations of the type, or else those the configuration allows
export function endTypes (typeId: string, side: 'from' | 'to', selected: ILink[]): string[] {
  const chosen = selected.filter(x => x.TypeId === typeId).map(x => side === 'from' ? x.FromEntityTypeId : x.ToEntityTypeId)
  if (chosen.length > 0) {
    return [...new Set(chosen)]
  }
  const allowed = configService.getLinkConfiguration(typeId)?.AllowedRelations.map(x => side === 'from' ? x.FromEntityTypeId : x.ToEntityTypeId) ?? []
  return configService.getEntityConfigurations().filter(x => allowed.some(a => compareWildcard(a, x.TypeId))).map(x => x.TypeId)
}

// The properties of the types at an end, once each, as an end can be of more than one type
function endRows (types: string[], side: 'from' | 'to'): ColumnRow[] {
  const properties = types.flatMap(x => configService.getEntityConfiguration(x)?.Properties ?? [])
  const once = properties.filter((x, i) => properties.findIndex(p => p.TypeId === x.TypeId) === i)
  const [id, label, type] = mlaRows()
  return [
    { ...id, on: true, header: side === 'from' ? t('from') : t('to') },
    label,
    { ...type, header: side === 'from' ? t('export from type') : t('export to type') },
    ...propertyRows(once, false)
  ]
}

// A new template for a type: the id and all properties of an entity, where a relation goes from and to and its properties
export function typeDraft (draft: ExportDraft, typeId: string, kind: ExportKind, selected: ILink[]): ExportDraft {
  const properties = configService.getThingConfiguration(typeId).Properties
  const [id, ...rest] = mlaRows()
  return {
    ...draft,
    typeId,
    kind,
    columns: kind === 'entity' ? [{ ...id, on: true }, ...rest, ...propertyRows(properties, true)] : [...mlaRows(), ...propertyRows(properties, true)],
    from: kind === 'link' ? endRows(endTypes(typeId, 'from', selected), 'from') : [],
    to: kind === 'link' ? endRows(endTypes(typeId, 'to', selected), 'to') : [],
    dateFrom: { on: false, header: t('export date from') },
    dateTo: { on: false, header: t('export date to') }
  }
}

export function newExportDraft (id: string, type: { typeId: string, kind: ExportKind }, selected: ILink[]): ExportDraft {
  const empty: ExportDraft = {
    id, name: '', description: '', format: DEFAULT_FORMAT, kind: type.kind, typeId: type.typeId,
    columns: [], from: [], to: [], dateFrom: { on: false, header: '' }, dateTo: { on: false, header: '' }
  }
  return typeDraft(empty, type.typeId, type.kind, selected)
}

// The columns of a template first, in its order and with its headers, then those it leaves out
function withColumns (rows: ColumnRow[], columns: IExportColumn[]): ColumnRow[] {
  const used = columns.flatMap(c => {
    const row = rows.find(r => r.value === c.Value)
    return row != null ? [{ ...row, on: true, header: c.Header }] : []
  })
  return [...used, ...rows.filter(r => !columns.some(c => c.Value === r.value)).map(r => ({ ...r, on: false }))]
}

// A template to change, as the dialog shows it
export function templateExportDraft (template: IExportTemplate, selected: ILink[]): ExportDraft {
  const kind: ExportKind = template.Entity != null ? 'entity' : 'link'
  const draft = newExportDraft(template.Id, { typeId: template.Entity?.TypeId ?? template.Link?.TypeId ?? '', kind }, selected)
  const link = template.Link
  return {
    ...draft,
    name: template.Name,
    icon: template.Icon,
    description: template.Description,
    format: template.Format,
    columns: withColumns(draft.columns, (template.Entity ?? link)?.Columns ?? []),
    from: link != null ? withColumns(draft.from, link.From.Columns) : [],
    to: link != null ? withColumns(draft.to, link.To.Columns) : [],
    dateFrom: link?.DateFrom != null ? { on: true, header: link.DateFrom } : draft.dateFrom,
    dateTo: link?.DateTo != null ? { on: true, header: link.DateTo } : draft.dateTo
  }
}

function columnsOf (rows: ColumnRow[]): IExportColumn[] {
  return rows.filter(x => x.on).map(x => ({ Value: x.value, Header: x.header.trim() === '' ? x.name : x.header.trim() }))
}

export function exportDraftTemplate (draft: ExportDraft): IExportTemplate {
  const template: IExportTemplate = {
    Id: draft.id, Name: draft.name.trim(), Description: draft.description.trim(), Version: 1, Format: draft.format
  }
  if (draft.icon != null) {
    template.Icon = draft.icon
  }
  if (draft.kind === 'entity') {
    template.Entity = { TypeId: draft.typeId, Columns: columnsOf(draft.columns) }
  } else {
    template.Link = {
      TypeId: draft.typeId,
      DateFrom: draft.dateFrom.on ? draft.dateFrom.header.trim() || t('export date from') : undefined,
      DateTo: draft.dateTo.on ? draft.dateTo.header.trim() || t('export date to') : undefined,
      Columns: columnsOf(draft.columns),
      From: { Columns: columnsOf(draft.from) },
      To: { Columns: columnsOf(draft.to) }
    }
  }
  return template
}

// Whether the template writes anything
export function hasColumns (draft: ExportDraft): boolean {
  return [...draft.columns, ...draft.from, ...draft.to].some(x => x.on) || draft.dateFrom.on || draft.dateTo.on
}
