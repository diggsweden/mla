// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { DateTime } from 'luxon'
import { t } from 'i18next'
import type { IImportEntity, IImportTemplate, IPropertyConfiguration, ImportSource } from '../../interfaces/configuration'
import type { IEntity, IEvent, ILink, IProperty } from '../../interfaces/data-models'
import configService from '../../services/configurationService'
import { generateUUID, getId } from '../utils'
import { type CsvRecord, parseCsv } from './csv'
import { readDate, readValue } from './values'

// A value the template asks the user for, once per file
export interface ImportQuestion {
  key: string
  question: string
  help?: string
}

export interface SkippedRow {
  line: number
  reason: string
}

export interface ReadResult {
  entities: IEntity[]
  links: ILink[]
  events: IEvent[]
  rows: number
  skipped: SkippedRow[]
}

export interface ImportFile {
  // The names of the columns, from the header row or their numbers
  columns: string[]
  records: CsvRecord[]
}

type Part = 'Entity' | 'From' | 'To' | 'Link' | 'Event'

// Every place of a template that a value comes from, with the key its answer is kept under
function sources (template: IImportTemplate): Array<{ key: string, source: ImportSource }> {
  const res: Array<{ key: string, source: ImportSource }> = []
  const add = (part: Part, properties: Record<string, ImportSource>) => {
    Object.entries(properties).forEach(([id, source]) => { res.push({ key: part + ':' + id, source }) })
  }

  if (template.Entity) {
    add('Entity', template.Entity.Properties)
  }
  if (template.Link) {
    add('From', template.Link.From.Properties)
    add('To', template.Link.To.Properties)
    add('Link', template.Link.Properties)
    if (template.Link.DateFrom != null) res.push({ key: 'Link:DateFrom', source: template.Link.DateFrom })
    if (template.Link.DateTo != null) res.push({ key: 'Link:DateTo', source: template.Link.DateTo })
  }
  if (template.Event) {
    add('Event', template.Event.Properties)
    res.push({ key: 'Event:Date', source: template.Event.Date })
  }
  return res
}

// The columns of the file that the template reads, in the order the template names them
export function templateColumns (template: IImportTemplate): string[] {
  return [...new Set(sources(template).map(s => s.source).filter((s): s is string => typeof s === 'string'))]
}

export function templateQuestions (template: IImportTemplate): ImportQuestion[] {
  return sources(template).flatMap(({ key, source }) => typeof source === 'object' && 'Ask' in source ? [{ key, question: source.Ask, help: source.Help }] : [])
}

// The file as rows, with the names of its columns
export function readCsvFile (text: string, template: IImportTemplate): ImportFile {
  const records = parseCsv(text, template.Format.Delimiter)
  if (template.Format.Header) {
    const header = records[0]?.cells.map(c => c.trim()) ?? []
    return { columns: header, records: records.slice(1) }
  }

  const width = Math.max(0, ...records.map(r => r.cells.length))
  return { columns: Array.from({ length: width }, (_, i) => String(i + 1)), records }
}

export function missingColumns (template: IImportTemplate, file: ImportFile): string[] {
  return templateColumns(template).filter(c => !file.columns.includes(c))
}

class RowError extends Error {}

// Reads the rows of the file with the template. A row that cannot be read is left out, with the reason and its line in the file
export function readRows (template: IImportTemplate, file: ImportFile, answers: Record<string, string>): ReadResult {
  const format = template.Format
  const index = new Map(file.columns.map((c, i) => [c, i]))

  const raw = (key: string, source: ImportSource, cells: string[]): string | undefined => {
    if (typeof source === 'string') {
      const i = index.get(source)
      return i === undefined ? undefined : cells[i]
    }
    return 'Value' in source ? source.Value : answers[key]
  }

  const properties = (part: Part, config: IPropertyConfiguration[], from: Record<string, ImportSource>, cells: string[]): IProperty[] => {
    const res: IProperty[] = []
    for (const [id, source] of Object.entries(from)) {
      const propertyConfig = config.find(p => p.TypeId === id)
      if (propertyConfig == null) {
        continue
      }
      const read = readValue(raw(part + ':' + id, source, cells), propertyConfig, format)
      if ('reason' in read) {
        throw new RowError(read.reason)
      }
      if (read.value !== undefined) {
        res.push({ TypeId: id, Value: read.value })
      }
    }
    return res
  }

  const date = (key: string, source: ImportSource | undefined, cells: string[], required: boolean): DateTime | undefined => {
    if (source == null) {
      return undefined
    }
    const text = (raw(key, source, cells) ?? '').trim()
    if (text === '') {
      if (required) throw new RowError(t('import missing', { name: t('date') }))
      return undefined
    }
    const value = readDate(text, format.Date)
    if (value == null) {
      throw new RowError(t('import not a date', { name: t('date'), value: text, format: format.Date }))
    }
    return value
  }

  const entity = (part: Part, from: IImportEntity, cells: string[]): IEntity => {
    const config = configService.getEntityConfiguration(from.TypeId)
    if (config == null) {
      throw new RowError(t('import unknown type', { type: from.TypeId }))
    }
    const props = properties(part, config.Properties, from.Properties, cells)
    const id = from.Id.map(p => {
      const value = props.find(x => x.TypeId === p)?.Value
      if (value == null || value === '') {
        throw new RowError(t('import missing', { name: config.Properties.find(x => x.TypeId === p)?.Name ?? p }))
      }
      return String(value)
    })
    return {
      Id: id.join(' '),
      TypeId: config.TypeId,
      // Given by the store when it is added
      InternalId: undefined as unknown as string,
      LabelShort: '',
      LabelLong: '',
      LabelChart: '',
      SourceSystemId: template.Name,
      Properties: props
    }
  }

  // The same entity on many rows is added once, with the values of the last row that has them
  const entities = new Map<string, IEntity>()
  const keep = (e: IEntity) => {
    const found = entities.get(getId(e))
    entities.set(getId(e), found == null ? e : { ...found, Properties: [...found.Properties.filter(p => !e.Properties.some(x => x.TypeId === p.TypeId)), ...e.Properties] })
  }
  const links = new Map<string, ILink>()
  const events: IEvent[] = []
  const skipped: SkippedRow[] = []

  for (const record of file.records) {
    const cells = record.cells
    try {
      if (template.Entity) {
        keep(entity('Entity', template.Entity, cells))
      } else if (template.Link) {
        const l = template.Link
        const config = configService.getLinkConfiguration(l.TypeId)
        if (config == null) {
          throw new RowError(t('import unknown type', { type: l.TypeId }))
        }
        const from = entity('From', l.From, cells)
        const to = entity('To', l.To, cells)
        const link: ILink = {
          Id: from.Id + '-' + config.TypeId + '-' + to.Id,
          TypeId: config.TypeId,
          InternalId: undefined as unknown as string,
          LabelShort: '',
          LabelLong: '',
          LabelChart: '',
          SourceSystemId: template.Name,
          Properties: properties('Link', config.Properties, l.Properties, cells),
          FromEntityId: from.Id,
          FromEntityTypeId: from.TypeId,
          ToEntityId: to.Id,
          ToEntityTypeId: to.TypeId,
          Direction: 'TO',
          DateFrom: date('Link:DateFrom', l.DateFrom, cells, false),
          DateTo: date('Link:DateTo', l.DateTo, cells, false)
        }
        keep(from)
        keep(to)
        links.set(getId(link) + (link.DateFrom?.toISO() ?? '') + (link.DateTo?.toISO() ?? ''), link)
      } else if (template.Event) {
        const ev = template.Event
        const config = configService.getEventConfiguration(ev.TypeId)
        if (config == null) {
          throw new RowError(t('import unknown type', { type: ev.TypeId }))
        }
        // The event has its id already, so that what it is linked to can be found when it has been added
        events.push({
          Id: generateUUID(),
          TypeId: ev.TypeId,
          Date: date('Event:Date', ev.Date, cells, true)!,
          Properties: properties('Event', config.Properties, ev.Properties, cells),
          LinkFrom: {},
          LinkTo: {}
        })
      }
    } catch (e) {
      if (!(e instanceof RowError)) {
        throw e
      }
      skipped.push({ line: record.line, reason: e.message })
    }
  }

  return { entities: [...entities.values()], links: [...links.values()], events, rows: file.records.length, skipped }
}
