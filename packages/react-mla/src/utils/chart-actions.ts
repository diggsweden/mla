// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { produce } from 'immer'
import type { IEntityTypeConfiguration, IQueryIntegration } from '../interfaces/configuration'
import type { IViewConfiguration } from '../interfaces/configuration/view-configuration'
import type { IEntity, ILink, LinkDashStyle } from '../interfaces/data-models'
import configService from '../services/configurationService'
import viewService from '../services/viewService'
import useMainStore from '../store/main-store'
import { filterEntityIntegrations, getId } from './utils'

// Shared by the ribbon and the context menu

export function setIconColor (entities: IEntity[], color: string | undefined) {
  useMainStore.getState().updateEntity(...entities.map(e => produce(e, draft => { draft.Color = color })))
}

export function setLinkColor (links: ILink[], color: string | undefined) {
  useMainStore.getState().updateLink(...links.map(e => produce(e, draft => { draft.Color = color })))
}

// The icon the entities have of their own when it is the same for all, and how many of them have it decided by a rule
export function entityIcons (entities: IEntity[], viewConfiguration: IViewConfiguration): { selected?: string, ruled: number } {
  const own = new Set(entities.map(e => e.Icon))
  return {
    selected: own.size === 1 ? [...own][0] : undefined,
    ruled: entities.filter(e => viewService.getRule(e, viewConfiguration)?.Icon != null).length
  }
}

// An icon of its own for each entity, or the one of its type again when there is none
export function setEntityIcon (entities: IEntity[], icon: string | undefined) {
  useMainStore.getState().updateEntity(...entities.map(e => produce(e, draft => { draft.Icon = icon })))
}

// The mark points an entity out, with a ring around its icon
export function setMarkColor (entities: IEntity[], color: string | undefined) {
  useMainStore.getState().updateEntity(...entities.map(e => produce(e, draft => {
    draft.MarkColor = color
    draft.MarkIcon = color !== undefined ? 'outlined_circle' : undefined
  })))
}

export function setLinkWidth (links: ILink[], width: number) {
  useMainStore.getState().updateLink(...links.map(e => produce(e, draft => { draft.Width = width })))
}

export function setLinkStyle (links: ILink[], style: LinkDashStyle | undefined) {
  useMainStore.getState().updateLink(...links.map(e => produce(e, draft => { draft.Style = style })))
}

// In all their versions. Only those with a position can be on the map
export function setShownOnMap (entities: IEntity[], show: boolean) {
  const state = useMainStore.getState()
  const change = [] as IEntity[]
  for (const list of entities.map(e => state.entities[getId(e)] ?? [])) {
    for (const e of list) {
      if (e.Coordinates && e.ShowOnMap !== show) {
        change.push(produce(e, draft => { draft.ShowOnMap = show }))
      }
    }
  }
  state.updateEntity(...change)
}

export function selectType (typeId: string) {
  const state = useMainStore.getState()
  const ids = Object.values(state.entities).filter(e => e[0].TypeId === typeId).map(e => getId(e[0]))
  state.setSelected([...new Set([...state.selectedIds, ...ids])])
}

interface ChartEdge { id?: string | number, from?: string | number, to?: string | number, hidden?: boolean }

// Ids in the chart, hidden ones left out
export function neighboursOf (ids: string[], edges: ChartEdge[]): string[] {
  const selected = new Set(ids)
  const result = new Set<string>()
  for (const edge of edges) {
    if (edge.hidden === true || edge.id == null || edge.from == null || edge.to == null) continue
    const from = String(edge.from)
    const to = String(edge.to)
    if (selected.has(from) || selected.has(to)) {
      result.add(String(edge.id))
      result.add(from)
      result.add(to)
    }
  }
  return [...result]
}

export function endsOf (links: ILink[]): string[] {
  return [...new Set(links.flatMap(l => [l.FromEntityId + l.FromEntityTypeId, l.ToEntityId + l.ToEntityTypeId]))]
}

export interface ServiceChoice {
  service: IQueryIntegration
  count: number
  reason?: string
}

type Translate = (key: string, options?: Record<string, unknown>) => string

// A service that can not be used with the selection says why, by the Min and Max of its types, or that OR takes one type at a time
export function serviceChoices (services: IQueryIntegration[], entities: IEntity[], t: Translate): ServiceChoice[] {
  const types = entities.map(e => e.TypeId)
  const typeName = (typeId: string) => configService.getEntityConfiguration(typeId)?.Name ?? typeId
  const countOf = (typeId: string) => types.filter(x => x === typeId).length
  const wrongCount = (c: IEntityTypeConfiguration): string | undefined => {
    const count = countOf(c.TypeId)
    if (count < c.Min) return t('service at least', { count: c.Min, type: typeName(c.TypeId) })
    if (c.Max != null && count > c.Max) return t('service at most', { count: c.Max, type: typeName(c.TypeId) })
    return undefined
  }

  const result = [] as ServiceChoice[]
  for (const service of services) {
    const taken = service.Parameters.EntityTypes
    if (taken == null) continue
    const count = types.filter(x => taken.some(c => c.TypeId === x)).length
    if (count === 0) continue
    if (filterEntityIntegrations([service], types).length > 0) {
      result.push({ service, count })
      continue
    }
    let reason: string | undefined
    if (service.Parameters.EntityConfiguration === 'OR') {
      const present = taken.filter(c => countOf(c.TypeId) > 0)
      reason = present.length > 1
        ? t('service one type', { types: present.map(c => typeName(c.TypeId)).join(t('types or')) })
        : wrongCount(present[0])
    } else {
      reason = taken.map(wrongCount).find(r => r != null)
    }
    result.push({ service, count, reason: reason ?? t('service not for selection') })
  }
  return result
}
