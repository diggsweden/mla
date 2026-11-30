// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect } from 'react'
import type { Network } from 'vis-network'
import viewService from '../../../services/viewService'
import useAppStore from '../../../store/app-store'
import { RING_RADIUS, drawEdgeBands, drawSelectedEdge, ring } from '../../../utils/vis-selection'
import { capture } from '../../../utils/chart-image'

const HOVER = '#94a3b8'
const HOVER_TINT = '#f1f5f9'

// A band behind the selected relations and the one under the pointer, and a ring around the entity under the pointer to show what a click selects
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
    const before = (ctx: CanvasRenderingContext2D) => {
      drawEdgeBands(network, ctx, viewService.getTheme().Primary, HOVER, !capture.active)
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
    // vis-network only drops what is hovered when the mouse moves over the chart. A menu that opens under the mouse,
    // or the mouse leaving the chart, does not move it there, so the hover is dropped here
    const selection = (network as unknown as { selectionHandler: { hoverObj: { nodes: Record<string, { hover: boolean }>, edges: Record<string, { hover: boolean }> } } }).selectionHandler
    const container = (network as unknown as { body: { container: HTMLElement } }).body.container
    const dropHover = () => {
      const hover = selection.hoverObj
      if (hovered == null && Object.keys(hover.nodes).length === 0 && Object.keys(hover.edges).length === 0) return
      Object.values(hover.nodes).forEach(n => { n.hover = false })
      Object.values(hover.edges).forEach(e => { e.hover = false })
      selection.hoverObj = { nodes: {}, edges: {} }
      hovered = undefined
      network.redraw()
    }
    const stopMenu = useAppStore.subscribe((state, previous) => {
      if (state.contextmenuPosition != null && previous.contextmenuPosition == null) dropHover()
    })

    network.on('hoverNode', onHover)
    network.on('blurNode', onBlur)
    network.on('beforeDrawing', before)
    network.on('afterDrawing', after)
    container.addEventListener('mouseleave', dropHover)
    return () => {
      network.off('hoverNode', onHover)
      network.off('blurNode', onBlur)
      network.off('beforeDrawing', before)
      network.off('afterDrawing', after)
      container.removeEventListener('mouseleave', dropHover)
      stopMenu()
    }
  }, [network])
}
