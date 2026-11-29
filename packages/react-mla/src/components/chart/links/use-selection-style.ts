// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect } from 'react'
import type { Network } from 'vis-network'
import viewService from '../../../services/viewService'
import { drawSelectedEdge, ring } from '../../../utils/vis-selection'

const HOVER = '#94a3b8'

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
      if (hovered != null && !(network.getSelectedNodes() as string[]).includes(hovered)) {
        const position = (network.getPositions([hovered]) as Record<string, { x: number, y: number } | undefined>)[hovered]
        if (position != null) {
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
