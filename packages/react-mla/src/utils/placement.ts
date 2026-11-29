// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { produce } from 'immer'
import type { IEntity, ILink } from '../interfaces/data-models'
import { getId } from './utils'

export interface Point { x: number, y: number }

// What the placement needs to know of the chart
export interface Chart {
  positions: Record<string, Point>
  neighbours: (id: string) => string[]
}

// The length of a relation, and the room an entity needs with its name
const EDGE = 200
const ROOM = 150
const STEP = 60

const ends = (link: ILink) => [link.FromEntityId + link.FromEntityTypeId, link.ToEntityId + link.ToEntityTypeId]

// New entities are placed out from what they are linked to, breadth first, so that a chain of them stays together.
// The ones linked to an entity are spread in the largest empty angle around it, as far out as they need not to overlap,
// and pushed further out when something is already there. Entities without any link to the chart are placed beside it
export function placeEntities (chart: Chart, entities: IEntity[], links: ILink[]): IEntity[] {
  const placed = new Map<string, Point>(Object.entries(chart.positions))
  for (const e of entities) {
    if (e.PosX != null && e.PosY != null) {
      placed.set(getId(e), { x: e.PosX, y: e.PosY })
    }
  }

  const linked = new Map<string, string[]>()
  for (const [from, to] of links.map(ends)) {
    linked.set(from, [...(linked.get(from) ?? []), to])
    linked.set(to, [...(linked.get(to) ?? []), from])
  }
  const neighbours = (id: string) => [...new Set([...(linked.get(id) ?? []), ...(chart.positions[id] != null ? chart.neighbours(id) : [])])]

  const todo = entities.map(getId).filter(id => !placed.has(id))
  const isTodo = (id: string) => todo.includes(id)

  while (todo.length > 0) {
    let queue = [...placed.keys()].filter(id => neighbours(id).some(isTodo))
    if (queue.length === 0) {
      // A group without any link to what is placed starts from its most linked entity, beside the chart
      const root = [...todo].sort((a, b) => neighbours(b).length - neighbours(a).length)[0]
      placed.set(root, free(besideChart(placed), { x: 1, y: 0 }, placed))
      todo.splice(todo.indexOf(root), 1)
      queue = [root]
    }

    while (queue.length > 0) {
      const parent = queue.shift()!
      const children = neighbours(parent).filter(isTodo)
      if (children.length === 0) {
        continue
      }
      spread(parent, children, neighbours(parent).filter(id => placed.has(id)), placed)
      children.forEach(c => todo.splice(todo.indexOf(c), 1))
      queue.push(...children)
    }
  }

  return entities.map(e => {
    const p = placed.get(getId(e))
    return p == null || (e.PosX === p.x && e.PosY === p.y)
      ? e
      : produce(e, draft => {
        draft.PosX = p.x
        draft.PosY = p.y
      })
  })
}

function spread (parent: string, children: string[], around: string[], placed: Map<string, Point>) {
  const center = placed.get(parent)!
  const angles = around.map(id => {
    const p = placed.get(id)!
    return Math.atan2(p.y - center.y, p.x - center.x)
  }).sort((a, b) => a - b)

  // The largest empty angle between the entities already around the parent, or all around when there are none
  let start = -Math.PI / 2
  let gap = 2 * Math.PI
  for (let i = 0; i < angles.length; i++) {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + 2 * Math.PI
    if (i === 0 || next - angles[i] > gap) {
      start = angles[i]
      gap = next - angles[i]
    }
  }
  const full = angles.length === 0
  const slots = full ? children.length : children.length + 1

  // Far enough out for the children to have room along the arc
  const radius = Math.max(EDGE, (ROOM * slots) / gap)
  children.forEach((child, i) => {
    const angle = start + gap * (full ? i : i + 1) / slots
    const direction = { x: Math.cos(angle), y: Math.sin(angle) }
    placed.set(child, free({ x: center.x + direction.x * radius, y: center.y + direction.y * radius }, direction, placed))
  })
}

// Moves the point along the direction until nothing is too close
function free (point: Point, direction: Point, placed: Map<string, Point>): Point {
  let p = point
  for (let i = 0; i < 30 && closest(p, placed) < ROOM; i++) {
    p = { x: p.x + direction.x * STEP, y: p.y + direction.y * STEP }
  }
  return p
}

function closest (point: Point, placed: Map<string, Point>): number {
  let distance = Infinity
  for (const p of placed.values()) {
    distance = Math.min(distance, Math.hypot(p.x - point.x, p.y - point.y))
  }
  return distance
}

function besideChart (placed: Map<string, Point>): Point {
  if (placed.size === 0) {
    return { x: 0, y: 0 }
  }
  const points = [...placed.values()]
  const maxX = Math.max(...points.map(p => p.x))
  const minY = Math.min(...points.map(p => p.y))
  const maxY = Math.max(...points.map(p => p.y))
  return { x: maxX + EDGE + ROOM, y: (minY + maxY) / 2 }
}
