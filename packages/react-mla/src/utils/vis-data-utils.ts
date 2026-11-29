// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { Direction, IChartBase, IEntity, ILink, ITimeSpan } from '../interfaces/data-models'
import { getId } from './utils'
import { placeEntities } from './placement'
import viewService, { IIcon } from '../services/viewService'
import { Edge, Network, Node, Position } from 'vis-network'
import { IBaseViewConfiguration, IViewConfiguration, } from '../interfaces/configuration/view-configuration'
import configService from '../services/configurationService'
import { Interval } from 'luxon'

// Places the new entities by what they are linked to in the chart
export function setPositions(n: Network, entities: IEntity[], links: ILink[]): IEntity[] {
  const chart = {
    positions: n.getPositions() as Record<string, Position>,
    neighbours: (id: string) => n.getConnectedNodes(id) as string[]
  }
  return placeEntities(chart, entities, links)
}

export function isSelected(thing: IChartBase, selected: string[]): boolean {
  return selected.some(s => s === getId(thing))
}

export function isActive(thing: IChartBase, time: ITimeSpan): boolean {
  const interval = Interval.fromDateTimes(time.DateFrom, time.DateTo)

  if (thing.DateFrom == null && thing.DateTo == null) {
    return true
  }

  if (thing.DateFrom == null && thing.DateTo != null) {
    return interval.contains(thing.DateTo)
  }

  if (thing.DateTo == null && thing.DateFrom != null) {
    return interval.contains(thing.DateFrom)
  }

  if (thing.DateFrom != null && thing.DateTo != null) {
    if (thing.DateFrom.toISO() == thing.DateTo.toISO()) {
      return interval.contains(thing.DateFrom)
    } else {
      const interval2 = Interval.fromDateTimes(thing.DateFrom, thing.DateTo)
      if (interval2.isValid) {
        return interval.intersection(interval2) != null
      }
    }
  }

  return false
}

export function mapToNode(entity: IEntity, icon: IIcon | undefined, selected: boolean, active: boolean, historyMode: boolean, config: IViewConfiguration, view: IBaseViewConfiguration): Node {
  const usingLevels = config.Show.some(x => x.Level != null)

  const level = view.Level ?? (usingLevels ? 0 : undefined)
  let label = entity.LabelChart

  const attributes = viewService.getAttributes(entity)
  if (attributes.length > 0) {
    label += '\n' + attributes.map((a) => `<code>${a.text}</code>`).join('\n')
  }

  return {
    id: getId(entity),
    label,
    image: icon,
    size: 40,
    shape: icon === undefined ? undefined : 'image',
    x: entity.PosX,
    y: entity.PosY,
    fixed: (entity.PosX ?? entity.PosY) != null,
    level,
    hidden: !(selected || (view.Show ?? true)),
    opacity: !historyMode || active ? 1 : 0.3
  }
}

export function mapToEdge(link: ILink, selected: boolean, active: boolean, historyMode: boolean, linkCount: number, view: IBaseViewConfiguration): Edge {
  let label = link.LabelChart
  if (label === configService.getTypeName(link)) {
    label = ''
  }

  const mapDirection = (Direction: Direction): string => {
    switch (Direction) {
      case 'FROM': return 'from'
      case 'TO': return 'to'
      case 'BOTH': return 'to, from'
      default: return ''
    }
  }

  return {
    id: getId(link),
    from: link.FromEntityId + link.FromEntityTypeId,
    to: link.ToEntityId + link.ToEntityTypeId,
    label: !historyMode || active ? label : ' ',
    arrows: mapDirection(link.Direction),
    length: 300,
    hidden: !(selected || (active && historyMode) || ((view.Show ?? true) && !historyMode)),
    dashes: getDashes(link),
    smooth: linkCount > 1
      ? {
        enabled: true,
        type: 'dynamic',
        roundness: 0.5
      }
      : {
        enabled: false,
        type: '',
        roundness: 0
      },
    color: {
      color: link.MarkColor ? link.MarkColor : link.Color ?? view.Color ?? '#848484',
      highlight: link.MarkColor ? link.MarkColor : link.Color ?? view.Color ?? '#848484'
    },
    width: link.MarkColor ? 3 : 1
  }
}

function getDashes(link: ILink): boolean | number[] {
  switch (link.Style) {
    case 'DASHED': return true
    case 'DOTTED': return [2, 5]
    default: return false
  }
}

function getLinks(fromId: string, fromType: string, toId: string, toType: string, links: ILink[]): ILink[] {
  return links.filter(link =>
    ((link.FromEntityId === fromId && link.FromEntityTypeId === fromType) && (link.ToEntityId === toId && link.ToEntityTypeId === toType)) ||
    ((link.FromEntityId === toId && link.FromEntityTypeId === toType) && (link.ToEntityId === fromId && link.ToEntityTypeId === fromType))
  )
}

export function getLinkCount(link: ILink, links: ILink[]): number {
  return getLinks(link.FromEntityId, link.FromEntityTypeId, link.ToEntityId, link.ToEntityTypeId, links).length
}
