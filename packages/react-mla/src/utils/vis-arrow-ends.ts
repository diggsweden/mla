// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { Network } from 'vis-network'

interface Point { x: number, y: number }
interface ArrowData { core: Point }
interface EdgeValues { hidden?: boolean, arrowStrikethrough?: boolean, fromArrow?: boolean, toArrow?: boolean }
interface EdgeType {
  from: Point
  to: Point
  fromPoint: Point
  toPoint: Point
  getViaNode: () => unknown
  getArrowData: (ctx: CanvasRenderingContext2D, position: 'from' | 'to', viaNode: unknown, selected: boolean, hover: boolean, values: EdgeValues) => ArrowData
}
interface Edge {
  connected: boolean
  selected: boolean
  hover: boolean
  edgeType?: EdgeType
  getFormattingValues: () => EdgeValues
}
interface Body {
  edges?: Record<string, Edge | undefined>
  emitter?: { on: (event: string, callback: (ctx: CanvasRenderingContext2D) => void) => void }
}

// With arrowStrikethrough off, vis-network ends a line where its arrow starts, but finds that point only after the lines are drawn. A line drawn in a single frame, as when an edge is selected, then sticks out in front of the arrow
export function alignArrowEnds (network: Network) {
  const body = (network as unknown as { body?: Body }).body
  body?.emitter?.on('beforeDrawing', (ctx) => {
    for (const edge of Object.values(body.edges ?? {})) {
      const type = edge?.edgeType
      if (edge == null || type == null || !edge.connected) {
        continue
      }
      const values = edge.getFormattingValues()
      if (values.hidden === true || values.arrowStrikethrough !== false) {
        continue
      }
      // A curve is computed from the ends, so both are reset first, as vis-network does
      type.fromPoint = type.from
      type.toPoint = type.to
      const viaNode = type.getViaNode()
      const from = values.fromArrow === true ? type.getArrowData(ctx, 'from', viaNode, edge.selected, edge.hover, values).core : type.from
      const to = values.toArrow === true ? type.getArrowData(ctx, 'to', viaNode, edge.selected, edge.hover, values).core : type.to
      type.fromPoint = from
      type.toPoint = to
    }
  })
}

interface Renderer {
  _drawEdges?: (ctx: CanvasRenderingContext2D) => void
  _drawArrows?: (ctx: CanvasRenderingContext2D) => void
}

// vis-network draws the arrows after the entities, over the labels that their lines go under
export function drawArrowsWithLines (network: Network) {
  const renderer = (network as unknown as { renderer?: Renderer }).renderer
  const drawEdges = renderer?._drawEdges
  const drawArrows = renderer?._drawArrows
  if (renderer == null || drawEdges == null || drawArrows == null) {
    return
  }
  renderer._drawEdges = (ctx) => {
    drawEdges.call(renderer, ctx)
    drawArrows.call(renderer, ctx)
  }
  renderer._drawArrows = () => { /* drawn with the lines */ }
}
