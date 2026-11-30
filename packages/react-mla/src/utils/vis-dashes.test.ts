// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, describe, expect, test, vi } from 'vitest'
import { Network } from 'vis-network'
import { squareDashes } from './vis-dashes'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

// The ends of the lines that are drawn with a pattern, by the length of the first dash
async function caps (dashes: number[], fix: boolean) {
  const container = document.createElement('div')
  container.style.width = '400px'
  container.style.height = '300px'
  document.body.appendChild(container)
  const drawn: string[] = []
  vi.spyOn(CanvasRenderingContext2D.prototype, 'stroke').mockImplementation(function (this: CanvasRenderingContext2D) {
    if (this.getLineDash().length > 0) {
      drawn.push(this.lineCap)
    }
  })
  const network = new Network(container, {
    nodes: [{ id: 1, x: -100, y: 0, shape: 'dot', size: 10 }, { id: 2, x: 100, y: 0, shape: 'dot', size: 10 }],
    edges: [{ id: 'a', from: 1, to: 2, dashes }]
  }, { physics: false, edges: { smooth: false } })
  if (fix) {
    squareDashes(network)
  }
  network.redraw()
  await new Promise(resolve => setTimeout(resolve, 50))
  network.destroy()
  return [...new Set(drawn)]
}

describe('the dashes of a link', () => {
  test('end straight', async () => {
    expect(await caps([8, 6], true)).toEqual(['butt'])
  })

  test('end round by vis-network without the fix', async () => {
    expect(await caps([8, 6], false)).toEqual(['round'])
  })

  test('are round when they are dots', async () => {
    expect(await caps([0, 6], true)).toEqual(['round'])
  })
})
