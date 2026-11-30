// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { Network } from 'vis-network'
import type { IShape } from '../interfaces/data-models/shape'

// An area of the chart, in the units of the chart
export interface Rect { left: number, top: number, right: number, bottom: number }

export interface ImageOptions {
  edgeLabels: boolean
  shapes: boolean
  selection: boolean
  background: boolean
}

// Read by what draws on the chart, so that it can leave things out of a picture
export const capture = { active: false, options: { edgeLabels: true, shapes: true, selection: true, background: true } as ImageOptions }

// The largest picture the browsers draw reliably
const MAX_SIDE = 8000
const MARGIN = 30

interface Label { elementOptions: { label?: string, scaling: { label: { drawThreshold: number } } } }
interface Body {
  nodeIndices: string[]
  nodes: Record<string, { labelModule: Label } | undefined>
  edges: Record<string, { labelModule: Label } | undefined>
}
interface Internals {
  body: Body
  canvas: { frame: { canvas: HTMLCanvasElement } }
}
const internals = (network: Network) => network as unknown as Internals

function union (rects: Rect[]): Rect | undefined {
  if (rects.length === 0) {
    return undefined
  }
  return {
    left: Math.min(...rects.map(r => r.left)) - MARGIN,
    top: Math.min(...rects.map(r => r.top)) - MARGIN,
    right: Math.max(...rects.map(r => r.right)) + MARGIN,
    bottom: Math.max(...rects.map(r => r.bottom)) + MARGIN
  }
}

function shapeRect (shape: IShape): Rect {
  const x2 = shape.X + shape.Width
  const y2 = shape.Y + shape.Height
  return { left: Math.min(shape.X, x2), top: Math.min(shape.Y, y2), right: Math.max(shape.X, x2), bottom: Math.max(shape.Y, y2) }
}

// Everything that is shown, with the names of the entities and the shapes
export function chartBounds (network: Network, shapes: IShape[]): Rect | undefined {
  const nodes = internals(network).body.nodeIndices.map(id => network.getBoundingBox(id))
  return union([...nodes, ...shapes.map(shapeRect)])
}

// The selected entities, and the entities at the ends of the selected relations
export function selectedBounds (network: Network, ids: string[]): Rect | undefined {
  const shown = new Set(internals(network).body.nodeIndices)
  const nodes = new Set(ids.filter(id => shown.has(id)))
  for (const id of ids) {
    const ends = shown.has(id) ? [] : network.getConnectedNodes(id) as string[]
    ends.forEach(e => nodes.add(e))
  }
  return union([...nodes].map(id => network.getBoundingBox(id)))
}

// What is shown in the chart now
export function visibleBounds (network: Network): Rect {
  const canvas = internals(network).canvas.frame.canvas
  const topLeft = network.DOMtoCanvas({ x: 0, y: 0 })
  const bottomRight = network.DOMtoCanvas({ x: canvas.clientWidth, y: canvas.clientHeight })
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y }
}

// The size of a picture of the area at the given number of pixels per unit of the chart, smaller if it would be too large
export function imageSize (rect: Rect, factor: number): { width: number, height: number } {
  const width = (rect.right - rect.left) * factor
  const height = (rect.bottom - rect.top) * factor
  const fit = Math.min(1, MAX_SIDE / Math.max(width, height))
  return { width: Math.round(width * fit), height: Math.round(height * fit) }
}

// Draws the area at the given width in pixels. The chart is made that large and moved to the area for a moment,
// in the same task, so nothing of it is seen, and then put back as it was
export function renderChart (network: Network, rect: Rect, width: number, options: ImageOptions): HTMLCanvasElement {
  const ratio = window.devicePixelRatio || 1
  const areaWidth = rect.right - rect.left
  const areaHeight = rect.bottom - rect.top
  const cssWidth = Math.max(1, Math.round(width / ratio))
  const cssHeight = Math.max(1, Math.round(cssWidth * areaHeight / areaWidth))

  const position = network.getViewPosition()
  const scale = network.getScale()
  const selection = network.getSelection()
  const { body, canvas } = internals(network)
  const labels = new Map<string, string | undefined>()
  const thresholds = new Map<{ drawThreshold: number }, number>()

  capture.active = true
  capture.options = options
  try {
    if (!options.selection) {
      network.unselectAll()
    }
    if (!options.edgeLabels) {
      for (const [id, edge] of Object.entries(body.edges)) {
        if (edge != null) {
          labels.set(id, edge.labelModule.elementOptions.label)
          edge.labelModule.elementOptions.label = undefined
        }
      }
    }
    // vis-network leaves out names that would be smaller than its threshold, also in a small picture
    for (const thing of [...Object.values(body.nodes), ...Object.values(body.edges)]) {
      const scaling = thing?.labelModule.elementOptions.scaling.label
      // The options can be shared, so each is kept once, before it is changed
      if (scaling != null && !thresholds.has(scaling)) {
        thresholds.set(scaling, scaling.drawThreshold)
        scaling.drawThreshold = 0
      }
    }
    network.setSize(cssWidth + 'px', cssHeight + 'px')
    network.moveTo({ position: { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 }, scale: cssWidth / areaWidth, animation: false })
    network.redraw()

    const picture = document.createElement('canvas')
    picture.width = canvas.frame.canvas.width
    picture.height = canvas.frame.canvas.height
    const ctx = picture.getContext('2d')!
    if (options.background) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, picture.width, picture.height)
    }
    ctx.drawImage(canvas.frame.canvas, 0, 0)
    return picture
  } finally {
    for (const [id, label] of labels) {
      const edge = body.edges[id]
      if (edge != null) {
        edge.labelModule.elementOptions.label = label
      }
    }
    for (const [scaling, threshold] of thresholds) {
      scaling.drawThreshold = threshold
    }
    capture.active = false
    network.setSize('100%', '100%')
    network.moveTo({ position, scale, animation: false })
    network.setSelection(selection, { highlightEdges: false })
    network.redraw()
  }
}

export async function toPngBlob (canvas: HTMLCanvasElement): Promise<Blob> {
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => { blob != null ? resolve(blob) : reject(new Error('Failed to convert canvas')) }, 'image/png')
  })
}
