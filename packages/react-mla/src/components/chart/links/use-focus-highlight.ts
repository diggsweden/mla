// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect } from 'react'
import type { Network } from 'vis-network'
import useAppStore from '../../../store/app-store'
import useMainStore from '../../../store/main-store'
import viewService from '../../../services/viewService'
import { RING_WIDTH, ring } from '../../../utils/vis-selection'
import { capture } from '../../../utils/chart-image'

// Shows which of the selected the properties panel is about, with a thicker ring
export function useFocusHighlight (network: Network | undefined) {
  const focusedId = useAppStore((state) => state.focusedId)
  const selectedIds = useMainStore((state) => state.selectedIds)

  useEffect(() => {
    // A single selected item already has its ring
    if (network == null || focusedId == null || (selectedIds.length < 2 && selectedIds.includes(focusedId))) {
      return
    }
    const id = focusedId
    const after = (ctx: CanvasRenderingContext2D) => {
      if (capture.active) return
      const position = (network.getPositions([id]) as Record<string, { x: number, y: number } | undefined>)[id]
      if (position == null) return
      ring(ctx, position.x, position.y, viewService.getTheme().Primary, RING_WIDTH * 1.8)
    }
    network.on('afterDrawing', after)
    network.redraw()
    return () => {
      network.off('afterDrawing', after)
      network.redraw()
    }
  }, [network, focusedId, selectedIds])
}
