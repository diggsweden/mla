// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, describe, expect, test, vi } from 'vitest'
import { Network } from 'vis-network'
import { alignArrowEnds, drawArrowsWithLines, roundIconBorders } from './vis-arrow-ends'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

async function draw (fix: boolean) {
  const container = document.createElement('div')
  container.style.width = '400px'
  container.style.height = '300px'
  document.body.appendChild(container)
  const ends: number[] = []
  vi.spyOn(CanvasRenderingContext2D.prototype, 'lineTo').mockImplementation((x) => { ends.push(x) })

  const network = new Network(container, {
    nodes: [{ id: 1, x: -100, y: 0, shape: 'dot', size: 10 }, { id: 2, x: 100, y: 0, shape: 'dot', size: 10 }],
    edges: [{ id: 'a', from: 1, to: 2, arrows: 'to' }]
  }, { physics: false, edges: { arrowStrikethrough: false, smooth: false } })
  if (fix) {
    alignArrowEnds(network)
  }
  network.redraw()
  await new Promise(resolve => setTimeout(resolve, 50))
  network.destroy()
  return ends[0]
}

describe('the line of a relation with an arrow', () => {
  test('ends where the arrow starts, also in the first frame after it was changed', async () => {
    // The second entity has its edge at 90, and the arrow is about 18 long
    expect(await draw(true)).toBeLessThan(80)
  })

  test('is drawn into the entity by vis-network without the fix', async () => {
    expect(await draw(false)).toBeGreaterThan(90)
  })
})

// A fill is the arrow head, a text is a name
async function drawOrder (fix: boolean) {
  const container = document.createElement('div')
  container.style.width = '400px'
  container.style.height = '300px'
  document.body.appendChild(container)
  const drawn: string[] = []
  vi.spyOn(CanvasRenderingContext2D.prototype, 'fill').mockImplementation(() => { drawn.push('arrow') })
  vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText').mockImplementation(() => { drawn.push('name') })

  const network = new Network(container, {
    nodes: [{ id: 1, x: -100, y: 0, shape: 'text', label: 'Anna' }, { id: 2, x: 100, y: 0, shape: 'text', label: 'Bo' }],
    edges: [{ id: 'a', from: 1, to: 2, arrows: 'to' }]
  }, { physics: false, edges: { arrowStrikethrough: false, smooth: false } })
  if (fix) {
    drawArrowsWithLines(network)
  }
  network.redraw()
  await new Promise(resolve => setTimeout(resolve, 50))
  network.destroy()
  return drawn
}

describe('the head of an arrow', () => {
  test('is drawn with its line, under the names of the entities', async () => {
    const drawn = await drawOrder(true)
    expect(drawn.join(',')).toMatch(/^arrow,name,name(,arrow,name,name)*$/)
  })

  test('is drawn over the names by vis-network without the fix', async () => {
    const drawn = await drawOrder(false)
    expect(drawn.join(',')).toMatch(/^name,name,arrow(,name,name,arrow)*$/)
  })
})

// Where the line from an entity at an angle ends at an icon, measured from the middle of the icon
async function iconBorder (fix: boolean) {
  const container = document.createElement('div')
  container.style.width = '400px'
  container.style.height = '300px'
  document.body.appendChild(container)
  const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>')
  const network = new Network(container, {
    nodes: [{ id: 1, x: -100, y: -100, shape: 'dot', size: 5 }, { id: 2, x: 0, y: 0, shape: 'image', image, size: 40 }],
    edges: [{ id: 'a', from: 1, to: 2, arrows: 'to' }]
  }, { physics: false, edges: { arrowStrikethrough: false, smooth: false } })
  if (fix) {
    roundIconBorders(network)
  }
  network.redraw()
  await new Promise(resolve => setTimeout(resolve, 50))
  const node = (network as unknown as { body: { nodes: Record<string, { distanceToBorder: (ctx: undefined, angle: number) => number }> } }).body.nodes[2]
  const distance = node.distanceToBorder(undefined, Math.PI / 4)
  network.destroy()
  return distance
}

describe('the arrow at an icon', () => {
  test('ends at the circle the icon is drawn on, also at an angle', async () => {
    expect(await iconBorder(true)).toBeCloseTo(40)
  })

  test('ends at the square around the icon without the fix', async () => {
    expect(await iconBorder(false)).toBeGreaterThan(55)
  })
})
