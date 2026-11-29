// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { DragEvent } from 'react'

export interface IDropPosition {
  x: number
  y: number
}

type DropHandler = (position: IDropPosition | null) => void

const ENTITY_DRAG_TYPE = 'application/x-mla-entity'

// Only one drag can be active at a time, so the source of the current drag is kept here
// until the chart reports where it was dropped
let activeDrop: DropHandler | null = null

// The width of an entity in the chart at zoom 1, the size of its image there
export const ENTITY_SIZE = 80

export function startEntityDrag (event: DragEvent, onDrop: DropHandler, preview?: { image: HTMLImageElement, size: number }) {
  event.dataTransfer.setData(ENTITY_DRAG_TYPE, 'entity')
  event.dataTransfer.effectAllowed = 'move'
  if (preview) {
    // An image that is not in the page is drawn at different sizes by the browsers, so the offset of the pointer would
    // not be its middle. It is drawn in an element of the size it gets in the chart, which is taken away once the drag has started
    const ratio = window.devicePixelRatio || 1
    const canvas = document.createElement('canvas')
    canvas.width = preview.size * ratio
    canvas.height = preview.size * ratio
    Object.assign(canvas.style, { position: 'fixed', top: '-1000px', left: '-1000px', width: preview.size + 'px', height: preview.size + 'px' })
    canvas.getContext('2d')?.drawImage(preview.image, 0, 0, canvas.width, canvas.height)
    document.body.appendChild(canvas)
    event.dataTransfer.setDragImage(canvas, preview.size / 2, preview.size / 2)
    window.setTimeout(() => { canvas.remove() }, 0)
  }
  activeDrop = onDrop
}

export function endEntityDrag () {
  activeDrop = null
}

export function isEntityDrag (event: DragEvent) {
  return event.dataTransfer.types.includes(ENTITY_DRAG_TYPE)
}

export function dropEntity (position: IDropPosition | null) {
  const handler = activeDrop
  activeDrop = null
  handler?.(position)
}
