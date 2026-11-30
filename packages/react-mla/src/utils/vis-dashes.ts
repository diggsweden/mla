// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { Network } from 'vis-network'

interface Values { dashes?: boolean | number[] }
interface EdgeType {
  from: unknown
  to: unknown
  _line: (ctx: CanvasRenderingContext2D, values: Values, viaNode: unknown) => void
  _drawDashedLine: (ctx: CanvasRenderingContext2D, values: Values, viaNode: unknown) => void
  squareDashes?: boolean
}
interface Body {
  edges?: Record<string, { edgeType?: EdgeType } | undefined>
  emitter?: { on: (event: string, callback: () => void) => void }
}

// vis-network ends every dash with a round cap. A dash of a dashed link ends straight, as on the shapes, while a dot is
// a dash without length and needs its round cap to be seen
export function squareDashes (network: Network) {
  const body = (network as unknown as { body?: Body }).body
  body?.emitter?.on('beforeDrawing', () => {
    for (const edge of Object.values(body.edges ?? {})) {
      const type = edge?.edgeType
      // The type is made again when the options of the link change, so each new one is changed once
      if (type == null || type.squareDashes === true) {
        continue
      }
      type.squareDashes = true
      const drawRound = type._drawDashedLine.bind(type)
      type._drawDashedLine = (ctx, values, viaNode) => {
        const pattern = values.dashes
        // Dots, and a link from an entity to itself, are drawn as vis-network draws them
        if (!Array.isArray(pattern) || pattern[0] === 0 || type.from === type.to) {
          drawRound(ctx, values, viaNode)
          return
        }
        ctx.save()
        ctx.lineCap = 'butt'
        ctx.setLineDash(pattern)
        type._line(ctx, values, viaNode)
        ctx.restore()
      }
    }
  })
}
