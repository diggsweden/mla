// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { IEntity } from '../../interfaces/data-models'
import configService from '../../services/configurationService'
import { assignLinks } from '../event-utils'
import { getId } from '../utils'
import type { ReadResult } from './read'

// What is added of one type, and how many of them are already in the chart
export interface SummaryRow {
  kind: 'entity' | 'link' | 'event'
  typeId: string
  name: string
  count: number
  existing: number
}

export interface ImportSummary {
  rows: SummaryRow[]
  // The entities that are not in the chart, to warn when they are many
  newEntities: number
}

// What the import will add to a chart with these entities. The entities of events are found and created as when the events
// are added, so that the numbers are the same as afterwards
export function summarize (result: ReadResult, chart: Record<string, IEntity[]>, links: Record<string, unknown>): ImportSummary {
  const rows = new Map<string, SummaryRow>()
  const count = (kind: SummaryRow['kind'], typeId: string, existing: boolean) => {
    const key = kind + ':' + typeId
    let row = rows.get(key)
    if (row == null) {
      const name = kind === 'link'
        ? configService.getLinkConfiguration(typeId)?.Name
        : kind === 'event' ? configService.getEventConfiguration(typeId)?.Name : configService.getEntityConfiguration(typeId)?.Name
      row = { kind, typeId, name: name ?? typeId, count: 0, existing: 0 }
      rows.set(key, row)
    }
    row.count++
    if (existing) row.existing++
  }

  for (const e of result.entities) {
    count('entity', e.TypeId, chart[getId(e)] != null)
  }

  if (result.events.length > 0) {
    const { events, created } = assignLinks(result.events, Object.values(chart).flat())
    const createdIds = new Set(created.map(e => getId(e)))
    created.forEach(e => { count('entity', e.TypeId, false) })
    const linked = new Map<string, string>()
    events.forEach(ev => {
      [...Object.values(ev.LinkFrom), ...Object.values(ev.LinkTo)].forEach(target => {
        const key = target.Id + target.TypeId
        if (!createdIds.has(key)) linked.set(key, target.TypeId)
      })
    })
    linked.forEach(typeId => { count('entity', typeId, true) })
    result.events.forEach(ev => { count('event', ev.TypeId, false) })
  }

  for (const l of result.links) {
    count('link', l.TypeId, links[getId(l)] != null)
  }

  const all = [...rows.values()]
  return {
    rows: all,
    newEntities: all.filter(r => r.kind === 'entity').reduce((sum, r) => sum + r.count - r.existing, 0)
  }
}
