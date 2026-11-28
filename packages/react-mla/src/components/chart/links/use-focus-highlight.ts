// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect } from 'react'
import type { Network } from 'vis-network'
import useAppStore from '../../../store/app-store'
import useMainStore from '../../../store/main-store'

const HIGHLIGHT = '#dbeafe'
const RADIUS = 34

// Shows which of the selected the properties panel is about
export function useFocusHighlight (network: Network | undefined) {
  const focusedId = useAppStore((state) => state.focusedId)
  const selectedIds = useMainStore((state) => state.selectedIds)

  useEffect(() => {
    // A single selected item is already highlighted by vis-network
    if (network == null || focusedId == null || (selectedIds.length < 2 && selectedIds.includes(focusedId))) {
      return
    }
    const id = focusedId
    const after = (ctx: CanvasRenderingContext2D) => {
      const position = (network.getPositions([id]) as Record<string, { x: number, y: number } | undefined>)[id]
      if (position == null) return
      // Multiplied, as the icons have a white background of their own
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = HIGHLIGHT
      ctx.beginPath()
      ctx.arc(position.x, position.y, RADIUS, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    network.on('afterDrawing', after)
    network.redraw()
    return () => {
      network.off('afterDrawing', after)
      network.redraw()
    }
  }, [network, focusedId, selectedIds])
}
