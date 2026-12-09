// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { IEventConfiguration, IImportEntity, IImportFormat, IImportLink, IImportTemplate, ILinkConfiguration, ImportSource } from '../../../interfaces/configuration'
import configService from '../../../services/configurationService'
import { type ImportFile, templateColumns } from '../../../utils/import/read'
import { compareWildcard } from '../../../utils/utils'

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
  entity: IImportEntity
  link: DraftLink
  event: DraftEvent
  name: string
  icon?: string
  description: string
}

export interface DraftEvent { TypeId: string, Date?: ImportSource, Properties: Record<string, ImportSource> }
export type DraftLink = IImportLink

export const emptyEntity = (): IImportEntity => ({ TypeId: '', Id: [], Properties: {} })

export function newDraft (id: string): Draft {
  return {
    id,
    format: { Type: 'csv', Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',', Date: 'yyyy-MM-dd HH:mm' },
    entity: emptyEntity(),
    link: { TypeId: '', Properties: {}, From: emptyEntity(), To: emptyEntity() },
    event: { TypeId: '', Properties: {} },
    name: '',
    description: ''
  }
}

// A saved template opened again in the guide, with a file to try it on when there is one
export function templateDraft (template: IImportTemplate, sample?: SampleFile): Draft {
  const empty = newDraft(template.Id)
  return {
    ...empty,
    sample,
    format: template.Format,
    kind: template.Entity ? 'Entity' : template.Link ? 'Link' : template.Event ? 'Event' : undefined,
    entity: template.Entity ?? empty.entity,
    link: template.Link ?? empty.link,
    event: template.Event ? { ...template.Event, Date: template.Event.Date === '' ? undefined : template.Event.Date } : empty.event,
    name: template.Name,
    icon: template.Icon,
    description: template.Description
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
  if (draft.kind === 'Entity') {
    template.Entity = draft.entity
  }
  if (draft.kind === 'Link') {
    template.Link = draft.link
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

// Whether a thing can be read from every row: a type, at least one property that makes the id, and the required properties
export function entityReady (entity: IImportEntity, file: ImportFile): boolean {
  const config = configService.getEntityConfiguration(entity.TypeId)
  if (config == null || entity.Id.length === 0) return false
  if (entity.Id.some(id => entity.Properties[id] == null)) return false
  if (config.Properties.some(p => p.Required === true && !sourceReady(entity.Properties[p.TypeId], file))) return false
  return Object.values(entity.Properties).every(s => sourceReady(s, file))
}

// How a link type may go between two entity types: as it is, the other way, or not at all
export function linkWay (type: ILinkConfiguration, from: string, to: string): 'same' | 'reversed' | undefined {
  if (type.AllowedRelations.some(r => compareWildcard(r.FromEntityTypeId, from) && compareWildcard(r.ToEntityTypeId, to))) return 'same'
  if (type.AllowedRelations.some(r => compareWildcard(r.FromEntityTypeId, to) && compareWildcard(r.ToEntityTypeId, from))) return 'reversed'
  return undefined
}

export function linkReady (link: DraftLink, file: ImportFile): boolean {
  const config = configService.getLinkConfiguration(link.TypeId)
  if (config == null || !entityReady(link.From, file) || !entityReady(link.To, file)) return false
  if (linkWay(config, link.From.TypeId, link.To.TypeId) !== 'same') return false
  if (config.Properties.some(p => p.Required === true && !sourceReady(link.Properties[p.TypeId], file))) return false
  return [...Object.values(link.Properties), ...[link.DateFrom, link.DateTo].filter(s => s != null)].every(s => sourceReady(s, file))
}

export function draftReady (draft: Draft, file: ImportFile): boolean {
  switch (draft.kind) {
    case 'Entity': return entityReady(draft.entity, file)
    case 'Link': return linkReady(draft.link, file)
    case 'Event': return eventReady(draft, file)
    default: return false
  }
}

// The columns that no part of the template reads
export function unusedColumns (draft: Draft, file: ImportFile): string[] {
  const used = new Set(templateColumns(draftTemplate(draft)))
  return file.columns.filter(c => !used.has(c))
}

// The column with the same name as a property, as the maker most often has named it so
export function sameName (name: string, file: ImportFile): string | undefined {
  return file.columns.find(c => c.trim().toLowerCase() === name.trim().toLowerCase())
}
