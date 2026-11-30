// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect } from 'react'
import type { Network } from 'vis-network'
import viewService from '../../../services/viewService'
import { RING_RADIUS, drawSelectedEdge, ring } from '../../../utils/vis-selection'
import { capture } from '../../../utils/chart-image'

const HOVER = '#94a3b8'
const HOVER_TINT = '#f1f5f9'

// The selected relations, and a ring around the entity under the pointer to show what a click selects
export function useSelectionStyle (network: Network | undefined) {
  useEffect(() => {
    if (network == null) {
      return
    }
    let hovered: string | undefined
    const onHover = ({ node }: { node: string }) => {
      hovered = node
      network.redraw()
    }
    const onBlur = () => {
      hovered = undefined
      network.redraw()
    }
    const after = (ctx: CanvasRenderingContext2D) => {
      const color = viewService.getTheme().Primary
      for (const id of network.getSelectedEdges() as string[]) {
        drawSelectedEdge(network, ctx, id, color)
      }
      if (hovered != null && !capture.active && !(network.getSelectedNodes() as string[]).includes(hovered)) {
        const position = (network.getPositions([hovered]) as Record<string, { x: number, y: number } | undefined>)[hovered]
        if (position != null) {
          // Multiplied, as the icons have a white background of their own
          ctx.save()
          ctx.globalCompositeOperation = 'multiply'
          ctx.fillStyle = HOVER_TINT
          ctx.beginPath()
          ctx.arc(position.x, position.y, RING_RADIUS, 0, 2 * Math.PI)
          ctx.fill()
          ctx.restore()
          ring(ctx, position.x, position.y, HOVER, 1.5)
        }
      }
    }
    network.on('hoverNode', onHover)
    network.on('blurNode', onBlur)
    network.on('afterDrawing', after)
    return () => {
      network.off('hoverNode', onHover)
      network.off('blurNode', onBlur)
      network.off('afterDrawing', after)
    }
  }, [network])
}
