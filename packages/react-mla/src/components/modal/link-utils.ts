// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { ILinkConfiguration } from '../../interfaces/configuration'
import type { Direction, IEntity, ILink } from '../../interfaces/data-models'
import configService from '../../services/configurationService'
import { compareWildcard, generateUUID } from '../../utils/utils'

// Seen from the two entities in the order the user gave them
export type LinkDirection = 'end' | 'start' | 'both' | 'none'

export const toLinkDirection: Record<Direction, LinkDirection> = { TO: 'end', FROM: 'start', BOTH: 'both', NONE: 'none' }
export const toDirection: Record<LinkDirection, Direction> = { end: 'TO', start: 'FROM', both: 'BOTH', none: 'NONE' }

// As the chart shows it, on one line and without the tags of the label
export function nameOf (entity: IEntity): string {
  return entity.LabelChart.split('\n')[0].replace(/<[^>]*>/g, '').trim() || entity.LabelShort || configService.getTypeName(entity)
}

export function allows (type: ILinkConfiguration, a: IEntity, b: IEntity): boolean {
  return type.AllowedRelations.some(r => compareWildcard(r.FromEntityTypeId, a.TypeId) && compareWildcard(r.ToEntityTypeId, b.TypeId)) ||
    type.AllowedRelations.some(r => compareWildcard(r.ToEntityTypeId, a.TypeId) && compareWildcard(r.FromEntityTypeId, b.TypeId))
}

export function directionOf (link: ILink, first: IEntity, second: IEntity, direction: LinkDirection): Direction {
  if (direction === 'both') return 'BOTH'
  if (direction === 'none') return 'NONE'
  const target = direction === 'end' ? second : first
  return link.ToEntityId === target.Id && link.ToEntityTypeId === target.TypeId ? 'TO' : 'FROM'
}

// Its start and end are as the type of relation has them
export function buildLink (first: IEntity, second: IEntity, type: ILinkConfiguration, direction: LinkDirection): ILink {
  const reversed = type.AllowedRelations.some(r => compareWildcard(r.FromEntityTypeId, second.TypeId) && compareWildcard(r.ToEntityTypeId, first.TypeId))
  const from = reversed ? second : first
  const to = reversed ? first : second
  const link: ILink = {
    Id: generateUUID(),
    InternalId: generateUUID(),
    TypeId: type.TypeId,
    GlobalType: type.GlobalType,
    LabelLong: '',
    LabelShort: '',
    LabelChart: '',
    SourceSystemId: 'Egenskapad',
    FromEntityId: from.Id,
    FromEntityTypeId: from.TypeId,
    ToEntityId: to.Id,
    ToEntityTypeId: to.TypeId,
    Direction: 'NONE',
    Properties: []
  }
  return { ...link, Direction: directionOf(link, first, second, direction) }
}

// Both ways between two of a kind, else towards the end the type has
export function defaultDirection (first: IEntity, second: IEntity, type: ILinkConfiguration): LinkDirection {
  if (first.TypeId === second.TypeId) return 'both'
  const link = buildLink(first, second, type, 'end')
  return link.Direction === 'TO' ? 'end' : 'start'
}
