// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { DateTime } from 'luxon'
import type { IChartBase, IEntity, ILink, IPhaseEvent } from '../../interfaces/data-models'
import type { IViewConfiguration } from '../../interfaces/configuration/view-configuration'
import configService from '../../services/configurationService'
import viewService from '../../services/viewService'
import { getId } from '../../utils/utils'

// from: the actor to the activity, to: the activity to the actor
export type RelationDirection = 'from' | 'to' | 'both' | 'none'

export interface Relation {
  actorKey: string
  role: string
  direction: RelationDirection
}

export interface Activity {
  key: string
  entity: IEntity
  // Numbered in order of time, the same in every view
  n: number
  date: DateTime
  color: string
  title: string
  description: string
  relations: Relation[]
}

export type UndatedActivity = Omit<Activity, 'n' | 'date'>

export interface Actor {
  key: string
  entity: IEntity
  name: string
  longName: string
  typeName: string
  icon: string
  iconColor: string
}

export interface Phase {
  id: string
  name: string
  color?: string
  from: DateTime
  until?: DateTime
}

export interface AnalysisSource {
  activityTypeId: string
  linkTypeId?: string
  rolePropertyId?: string
}

// Its own color, else the color of a rule, else the color of its type
export function colorOf (thing: IChartBase, viewConfiguration: IViewConfiguration): string {
  return thing.Color ?? viewService.getRule(thing, viewConfiguration)?.Color ?? viewService.getView(thing.TypeId, thing.GlobalType).Color ?? viewService.getTheme().Icon
}

function directionOf (link: ILink, activityIsFrom: boolean): RelationDirection {
  switch (link.Direction) {
    case 'TO': return activityIsFrom ? 'to' : 'from'
    case 'FROM': return activityIsFrom ? 'from' : 'to'
    case 'BOTH': return 'both'
    default: return 'none'
  }
}

function roleOf (link: ILink, rolePropertyId?: string): string {
  if (rolePropertyId) {
    const value = link.Properties.find(p => p.TypeId === rolePropertyId)?.Value
    if (value != null && value !== '') {
      return value.toString()
    }
  }

  return ''
}

function activityLinks (links: Record<string, ILink[]>, source: AnalysisSource): ILink[] {
  return Object.values(links).map(versions => versions[0]).filter(l => l != null && (source.linkTypeId == null || l.TypeId === source.linkTypeId))
}

// Relations to entities that are not in the chart are left out
function relationsOf (key: string, links: ILink[], entities: Record<string, IEntity[]>, source: AnalysisSource): Relation[] {
  const relations: Relation[] = []
  for (const link of links) {
    const fromKey = link.FromEntityId + link.FromEntityTypeId
    const toKey = link.ToEntityId + link.ToEntityTypeId
    const activityIsFrom = fromKey === key
    if (!activityIsFrom && toKey !== key) {
      continue
    }

    const actorKey = activityIsFrom ? toKey : fromKey
    if (actorKey === key || entities[actorKey] == null) {
      continue
    }

    relations.push({ actorKey, role: roleOf(link, source.rolePropertyId), direction: directionOf(link, activityIsFrom) })
  }
  return relations
}

function activityEntities (entities: Record<string, IEntity[]>, source: AnalysisSource): IEntity[] {
  return Object.values(entities).map(versions => versions[0]).filter(e => e != null && e.TypeId === source.activityTypeId)
}

export function getActivities (entities: Record<string, IEntity[]>, links: Record<string, ILink[]>, source: AnalysisSource, viewConfiguration: IViewConfiguration): Activity[] {
  const allLinks = activityLinks(links, source)
  const result = activityEntities(entities, source)
    .filter(e => (e.DateFrom ?? e.DateTo) != null)
    .map(entity => {
      const key = getId(entity)
      return {
        key,
        entity,
        n: 0,
        date: (entity.DateFrom ?? entity.DateTo)!,
        color: colorOf(entity, viewConfiguration),
        title: entity.LabelLong,
        description: entity.LabelShort !== entity.LabelLong ? entity.LabelShort : '',
        relations: relationsOf(key, allLinks, entities, source)
      }
    })

  result.sort((a, b) => a.date.toMillis() - b.date.toMillis() || a.key.localeCompare(b.key))
  result.forEach((a, i) => { a.n = i + 1 })
  return result
}

export function getUndatedActivities (entities: Record<string, IEntity[]>, links: Record<string, ILink[]>, source: AnalysisSource, viewConfiguration: IViewConfiguration): UndatedActivity[] {
  const allLinks = activityLinks(links, source)
  return activityEntities(entities, source)
    .filter(e => (e.DateFrom ?? e.DateTo) == null)
    .map(entity => {
      const key = getId(entity)
      return {
        key,
        entity,
        color: colorOf(entity, viewConfiguration),
        title: entity.LabelLong,
        description: entity.LabelShort !== entity.LabelLong ? entity.LabelShort : '',
        relations: relationsOf(key, allLinks, entities, source)
      }
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'sv'))
}

// Links of another type than the chosen one, which are not counted
export function countOtherLinks (entities: Record<string, IEntity[]>, links: Record<string, ILink[]>, source: AnalysisSource): number {
  if (source.linkTypeId == null) {
    return 0
  }

  const activityKeys = new Set(activityEntities(entities, source).map(e => getId(e)))
  return Object.values(links).map(versions => versions[0]).filter(link => {
    if (link == null || link.TypeId === source.linkTypeId) {
      return false
    }
    const fromKey = link.FromEntityId + link.FromEntityTypeId
    const toKey = link.ToEntityId + link.ToEntityTypeId
    return (activityKeys.has(fromKey) && entities[toKey] != null) || (activityKeys.has(toKey) && entities[fromKey] != null)
  }).length
}

export function getActor (entity: IEntity, viewConfiguration: IViewConfiguration): Actor {
  const view = viewService.getView(entity.TypeId, entity.GlobalType)
  const rule = viewService.getRule(entity, viewConfiguration)
  return {
    key: getId(entity),
    entity,
    name: entity.LabelShort,
    longName: entity.LabelLong,
    typeName: configService.getTypeName(entity),
    icon: viewService.getEntityIcon(entity, viewConfiguration),
    iconColor: entity.Color ?? rule?.Color ?? view.Color ?? viewService.getTheme().Icon
  }
}

export function getActorKeys (activities: Array<{ relations: Relation[] }>): string[] {
  const keys: string[] = []
  for (const activity of activities) {
    for (const relation of activity.relations) {
      if (!keys.includes(relation.actorKey)) {
        keys.push(relation.actorKey)
      }
    }
  }
  return keys
}

// Each phase lasts until the next one starts
export function getPhases (phaseEvents: IPhaseEvent[]): Phase[] {
  const sorted = [...phaseEvents].sort((a, b) => a.Date.toMillis() - b.Date.toMillis())
  return sorted.map((p, i) => ({ id: p.Id, name: p.Description, color: p.Color, from: p.Date, until: sorted[i + 1]?.Date }))
}

// The chosen period, or else from the first phase or activity to the last. Undefined when there is nothing to take it from
export function periodOf (from: string | undefined, to: string | undefined, activities: Activity[], phases: Phase[] = []): { first?: DateTime, last?: DateTime } {
  const day = (value?: string) => (value ? DateTime.fromISO(value) : undefined)
  const dates = [...activities.map(a => a.date), ...phases.map(p => p.from)].map(d => d.toLocal())
  const earliest = dates.length > 0 ? DateTime.min(...dates) : undefined
  const latest = dates.length > 0 ? DateTime.max(...dates) : undefined
  return {
    first: (day(from) ?? earliest)?.startOf('day'),
    last: (day(to) ?? latest)?.endOf('day')
  }
}

// A period without a start or an end is open there
export function inPeriod (activities: Activity[], from?: string, to?: string): Activity[] {
  const first = from ? DateTime.fromISO(from).startOf('day') : undefined
  const last = to ? DateTime.fromISO(to).endOf('day') : undefined
  return activities.filter(a => (first == null || a.date >= first) && (last == null || a.date <= last))
}

export function phasesOutside (phases: Phase[], first?: DateTime, last?: DateTime): Phase[] {
  return phases.filter(p => (last != null && p.from > last) || (first != null && p.until != null && p.until <= first))
}

// -1 when it is before the first phase
export function phaseIndexOf (activity: Activity, phases: Phase[]): number {
  let index = -1
  phases.forEach((p, i) => {
    if (activity.date >= p.from) {
      index = i
    }
  })
  return index
}
