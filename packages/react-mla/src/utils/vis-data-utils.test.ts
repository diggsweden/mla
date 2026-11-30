// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { beforeAll, describe, expect, test } from 'vitest'
import type { IBaseViewConfiguration } from '../interfaces/configuration/view-configuration'
import type { ILink } from '../interfaces/data-models'
import { initServices } from '../test-utils/setup'
import { countLinks, linkPair, mapToEdge } from './vis-data-utils'

beforeAll(async () => {
  await initServices()
})

const link = (more: Partial<ILink> = {}) => ({
  Id: 'l', TypeId: 'relation', FromEntityId: 'a', FromEntityTypeId: 'person', ToEntityId: 'b', ToEntityTypeId: 'person', Direction: 'NONE', ...more
}) as ILink
const edge = (more: Partial<ILink>) => mapToEdge(link(more), false, true, false, 1, {} as IBaseViewConfiguration)
const width = (more: Partial<ILink>) => edge(more).width

describe('the line of a link', () => {
  test('is as wide as the link says, and thin when it says nothing', () => {
    expect(width({})).toBe(1)
    expect(width({ Width: 4 })).toBe(4)
  })

  test('is thicker when the link is marked', () => {
    expect(width({ MarkColor: '#ff0000' })).toBe(3)
    expect(width({ Width: 4, MarkColor: '#ff0000' })).toBe(6)
  })

  test('keeps its gaps when it is thick, as they grow with the width', () => {
    expect(edge({ Style: 'DASHED' }).dashes).toEqual([8, 6])
    expect(edge({ Style: 'DASHED', Width: 4 }).dashes).toEqual([16, 12])
    expect(edge({ Style: 'DOTTED', Width: 4, MarkColor: '#ff0000' }).dashes).toEqual([0, 12])
  })

  test('is at least 1.5 wide when it is dashed or dotted, and its dashes stop growing at 4', () => {
    expect(width({ Style: 'DOTTED' })).toBe(1.5)
    expect(width({ Style: 'LINE' })).toBe(1)
    expect(edge({ Style: 'DASHED', Width: 8 }).dashes).toEqual([16, 12])
  })
})

describe('the links between two entities', () => {
  test('are counted together whichever way they go', () => {
    const between = (from: string, to: string, id: string) => link({ Id: id, FromEntityId: from, ToEntityId: to })
    const links = [between('a', 'b', '1'), between('b', 'a', '2'), between('a', 'c', '3')]
    const counts = countLinks(links)
    expect(links.map(l => counts.get(linkPair(l)))).toEqual([2, 2, 1])
  })
})
