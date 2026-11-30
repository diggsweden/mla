// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { ChosenLabelValues, EdgeOptions, IdType, Network, NodeOptions } from 'vis-network'

// The ring of a selected entity, in canvas units. It is drawn in the icon (canvas.ts) at the same size
export const RING_RADIUS = 37.6
export const RING_WIDTH = 2.7

interface EdgeValues { opacity: number }

// What the selected and hovered items look like, as the options of the nodes and the edges
export function selectionOptions (color: string): { nodes: NodeOptions, edges: EdgeOptions } {
  const label = (values: ChosenLabelValues, _id: IdType, selected: boolean) => {
    if (selected) {
      values.mod = 'bold'
      values.color = color
    }
  }
  // A link keeps its colour, width and dashes, and a band is drawn behind it instead (drawEdgeBands)
  const edge = (values: EdgeValues, _id: IdType, selected: boolean) => {
    if (selected) {
      values.opacity = 1
    }
  }
  return {
    nodes: { chosen: { node: true, label } },
    // vis-network takes functions here as for the nodes, but its types only have booleans
    edges: { chosen: { edge, label } as unknown as EdgeOptions['chosen'] }
  }
}

interface EdgeType {
  drawLine: (ctx: CanvasRenderingContext2D, values: object, selected: boolean, hover: boolean) => void
}
interface BandEdge {
  connected: boolean
  selected: boolean
  hover: boolean
  edgeType?: EdgeType
  getFormattingValues: () => { hidden?: boolean, width: number }
}

// How much wider the band behind a link is than its line, and how strong it is
const BAND = 9
const SELECTED_BAND = 0.32
const HOVER_BAND = 0.28

// The selected links, and the one under the pointer, get a band behind them along the same path, so that their own
// colour and dashes are seen on it. Drawn before the links and the entities, which cover its ends
export function drawEdgeBands (network: Network, ctx: CanvasRenderingContext2D, color: string, hoverColor: string, hover: boolean) {
  const edges = (network as unknown as { body: { edges: Record<string, BandEdge | undefined> } }).body.edges
  for (const edge of Object.values(edges)) {
    if (edge?.edgeType == null || !edge.connected || !(edge.selected || (hover && edge.hover))) {
      continue
    }
    const values = edge.getFormattingValues()
    if (values.hidden === true) {
      continue
    }
    ctx.save()
    ctx.lineCap = 'round'
    edge.edgeType.drawLine(ctx, {
      color: edge.selected ? color : hoverColor,
      opacity: edge.selected ? SELECTED_BAND : HOVER_BAND,
      width: values.width + BAND,
      dashes: false,
      inheritsColor: false,
      shadow: false
    }, false, false)
    ctx.restore()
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
