// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { IEventConfiguration, IImportFormat, IImportTemplate, ImportSource } from '../../../interfaces/configuration'
import configService from '../../../services/configurationService'
import type { ImportFile } from '../../../utils/import/read'

export type RowKind = 'Entity' | 'Event' | 'Link'

export interface SampleFile {
  name: string
  size: number
  blob?: Blob
  text: string
}

// What the maker of a template has chosen so far
export interface Draft {
  id: string
  sample?: SampleFile
  format: IImportFormat
  kind?: RowKind
  event: { TypeId: string, Date?: ImportSource, Properties: Record<string, ImportSource> }
  name: string
  icon?: string
  description: string
}

export function newDraft (id: string): Draft {
  return {
    id,
    format: { Type: 'csv', Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',', Date: 'yyyy-MM-dd HH:mm' },
    event: { TypeId: '', Properties: {} },
    name: '',
    description: ''
  }
}

// The template the draft gives, in the form it is saved and put in the configuration
export function draftTemplate (draft: Draft): IImportTemplate {
  const template: IImportTemplate = {
    Id: draft.id,
    Name: draft.name.trim(),
    Description: draft.description.trim(),
    Version: 1,
    Format: draft.format
  }
  if (draft.icon) {
    template.Icon = draft.icon
  }
  if (draft.kind === 'Event') {
    template.Event = { TypeId: draft.event.TypeId, Date: draft.event.Date ?? '', Properties: draft.event.Properties }
  }
  return template
}

// A source that can be read: a column of the file, a value that is written or a question that is asked
export function sourceReady (source: ImportSource | undefined, file: ImportFile): boolean {
  if (source == null) return false
  if (typeof source === 'string') return file.columns.includes(source)
  if ('Value' in source) return source.Value.trim() !== ''
  return source.Ask.trim() !== ''
}

// The properties of the event the links are made from: the parts of the generated links that are filled in by the template
export function generated (config: IEventConfiguration, properties: Record<string, ImportSource>) {
  const mapped = (id: string) => properties[id] != null
  return config.Generate.map(op => {
    const needs = [...new Set([...op.LinkFrom, ...op.LinkTo].map(x => x.PropertyTypeId))]
    return {
      op,
      active: op.LinkFrom.some(x => mapped(x.PropertyTypeId)) && op.LinkTo.some(x => mapped(x.PropertyTypeId)),
      missing: needs.filter(id => !mapped(id)).map(id => config.Properties.find(p => p.TypeId === id)?.Name ?? id)
    }
  })
}

// Whether the template has what it needs to read the rows as events of the chosen type
export function eventReady (draft: Draft, file: ImportFile): boolean {
  const config = configService.getEventConfiguration(draft.event.TypeId)
  if (config == null) return false
  if (!sourceReady(draft.event.Date, file)) return false
  const props = draft.event.Properties
  if (config.Properties.some(p => p.Required === true && !sourceReady(props[p.TypeId], file))) return false
  if (Object.values(props).some(s => !sourceReady(s, file))) return false
  return config.Generate.length === 0 || generated(config, props).some(g => g.active)
}

// The columns that no part of the template reads
export function unusedColumns (draft: Draft, file: ImportFile): string[] {
  const used = new Set([draft.event.Date, ...Object.values(draft.event.Properties)].filter((s): s is string => typeof s === 'string'))
  return file.columns.filter(c => !used.has(c))
}
