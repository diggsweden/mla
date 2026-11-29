// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { describe, expect, test } from 'vitest'
import type { ILink } from '../interfaces/data-models'
import { person } from '../test-utils/setup'
import { type Chart, type Point, placeEntities } from './placement'

const link = (from: string, to: string) =>
  ({ Id: from + to, TypeId: 'LT', FromEntityId: from, FromEntityTypeId: 'person', ToEntityId: to, ToEntityTypeId: 'person' }) as ILink

const chart = (positions: Record<string, Point>, edges: Array<[string, string]> = []): Chart => ({
  positions,
  neighbours: (id) => edges.filter(e => e.includes(id)).map(([a, b]) => (a === id ? b : a))
})

const at = (entities: ReturnType<typeof placeEntities>) =>
  Object.fromEntries(entities.map(e => [e.Id, { x: e.PosX!, y: e.PosY! }]))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x)

describe('new entities', () => {
  test('are placed around what they are linked to, without overlapping each other', () => {
    const placed = at(placeEntities(chart({ aperson: { x: 0, y: 0 } }), [person('a'), person('b'), person('c'), person('d')],
      [link('a', 'b'), link('a', 'c'), link('a', 'd')]))
    expect(placed.a).toEqual({ x: 0, y: 0 })
    for (const id of ['b', 'c', 'd']) {
      expect(distance(placed.a, placed[id])).toBeGreaterThanOrEqual(200)
    }
    expect(distance(placed.b, placed.c)).toBeGreaterThanOrEqual(150)
    expect(distance(placed.c, placed.d)).toBeGreaterThanOrEqual(150)
  })

  test('go to the empty side of an entity that already has neighbours', () => {
    // a has its neighbours to the right, so the new one goes to the left
    const placed = at(placeEntities(chart({ aperson: { x: 0, y: 0 }, xperson: { x: 200, y: -50 }, yperson: { x: 200, y: 50 } },
      [['aperson', 'xperson'], ['aperson', 'yperson']]), [person('n')], [link('a', 'n')]))
    expect(Math.abs(angle({ x: 0, y: 0 }, placed.n))).toBeGreaterThan(Math.PI / 2)
  })

  test('in a chain stay together, out from what is in the chart', () => {
    const placed = at(placeEntities(chart({ aperson: { x: 0, y: 0 } }), [person('b'), person('c')], [link('a', 'b'), link('b', 'c')]))
    expect(distance({ x: 0, y: 0 }, placed.b)).toBeLessThan(400)
    expect(distance(placed.b, placed.c)).toBeLessThan(400)
  })

  test('are moved out when something is already where they would go', () => {
    const placed = at(placeEntities(chart({ aperson: { x: 0, y: 0 }, xperson: { x: 0, y: -200 } }), [person('n')], [link('a', 'n')]))
    expect(distance(placed.n, { x: 0, y: -200 })).toBeGreaterThanOrEqual(150)
  })

  test('without a link to the chart are put together beside it, the same way each time', () => {
    const add = () => at(placeEntities(chart({ aperson: { x: 0, y: 0 }, bperson: { x: 300, y: 100 } }), [person('p'), person('q')], [link('p', 'q')]))
    const placed = add()
    expect(placed.p.x).toBeGreaterThan(300)
    expect(distance(placed.p, placed.q)).toBeLessThan(400)
    expect(add()).toEqual(placed)
  })

  test('keep a position they already have', () => {
    const [dropped] = placeEntities(chart({}), [person('d', {}, { PosX: 40, PosY: 60 })], [])
    expect(dropped).toMatchObject({ PosX: 40, PosY: 60 })
  })
})
