// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { ChosenLabelValues, EdgeOptions, IdType, Network, NodeOptions } from 'vis-network'

// The ring of a selected entity, in canvas units. It is drawn in the icon (canvas.ts) at the same size
export const RING_RADIUS = 37.6
export const RING_WIDTH = 2.7

interface EdgeValues { color: string, width: number, opacity: number }

// What the selected and hovered items look like, as the options of the nodes and the edges
export function selectionOptions (color: string): { nodes: NodeOptions, edges: EdgeOptions } {
  const label = (values: ChosenLabelValues, _id: IdType, selected: boolean) => {
    if (selected) {
      values.mod = 'bold'
      values.color = color
    }
  }
  const edge = (values: EdgeValues, _id: IdType, selected: boolean, hovering: boolean) => {
    if (selected) {
      values.color = color
      values.opacity = 1
      values.width = Math.max(values.width, 3)
    } else if (hovering) {
      values.width += 1
    }
  }
  return {
    nodes: { chosen: { node: true, label } },
    // vis-network takes functions here as for the nodes, but its types only have booleans
    edges: { chosen: { edge, label } as unknown as EdgeOptions['chosen'] }
  }
}

interface Label {
  elementOptions: { label?: string }
  fontOptions: { background?: string }
  getSize: () => { left: number, top: number, width: number, height: number }
}
interface Edge {
  from?: { x: number, y: number }
  to?: { x: number, y: number }
  labelModule: Label
  edgeType: { getViaNode: () => unknown }
  drawLabel: (ctx: CanvasRenderingContext2D, viaNode: unknown) => void
}

export function ring (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, width: number) {
  ctx.save()
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.beginPath()
  ctx.arc(x, y, RING_RADIUS, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.restore()
}

// vis-network draws the labels of the edges before the entities, so a selected one is drawn again on top, in a pill.
// The entities at its ends get a light ring, to show what it is between
export function drawSelectedEdge (network: Network, ctx: CanvasRenderingContext2D, id: string, color: string) {
  const edge = (network as unknown as { body: { edges: Record<string, Edge | undefined> } }).body.edges[id]
  if (edge?.from == null || edge.to == null) {
    return
  }

  ctx.save()
  ctx.globalAlpha = 0.45
  ring(ctx, edge.from.x, edge.from.y, color, 2)
  ring(ctx, edge.to.x, edge.to.y, color, 2)
  ctx.restore()

  const label = edge.labelModule
  if (!label.elementOptions.label) {
    return
  }
  const size = label.getSize()
  const height = size.height + 6
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(size.left - 8, size.top - 3, size.width + 16, height, height / 2)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.globalAlpha = 0.09
  ctx.fillStyle = color
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.lineWidth = 1.2
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()

  const background = label.fontOptions.background
  label.fontOptions.background = undefined
  edge.drawLabel(ctx, edge.edgeType.getViaNode())
  label.fontOptions.background = background
}
