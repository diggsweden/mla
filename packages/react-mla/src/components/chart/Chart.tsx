// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type DragEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { dropEntity, isEntityDrag } from '../../utils/entity-drag'
import { type Edge, Network, type Options } from 'vis-network'
import useAppStore from '../../store/app-store'
import useMainStore from '../../store/main-store'
import useKeyDown from '../../effects/keydown'
import { areArraysEqualSets, isSubSetOf } from '../../utils/utils'
import useMultiselect, { type PointCallback } from '../../utils/vis-multiselect-hook'

import type { IEntity } from '../../interfaces/data-models'
import { produce } from 'immer'
import ContentRenderer from './elements/ContentRenderer'
import ShapeTextEditor from './shapes/ShapeTextEditor'
import { draggedShapeType, isShapeDrag } from './shapes/shape-drag'
import { containsPoint, intersectsRect } from './shapes/shape-geometry'
import { useShapes } from './shapes/use-shapes'
import { useLinkDrawing } from './links/use-link-drawing'
import { useFocusHighlight } from './links/use-focus-highlight'
import { useSelectionStyle } from './links/use-selection-style'
import { internalUpdate } from '../../store/internal-actions'
import { alignLabelBackgrounds } from '../../utils/vis-label-background'
import { alignArrowEnds, drawArrowsWithLines, roundIconBorders } from '../../utils/vis-arrow-ends'
import { selectionOptions } from '../../utils/vis-selection'
import { squareDashes } from '../../utils/vis-dashes'
import { restoreMissingPointerDown } from '../../utils/pointer-down'
import { flush as flushChart } from './elements/chart-batch'
import viewService from '../../services/viewService'

interface ClickEvent {
  nodes: string[]
  edges: string[]
  event: PointerEvent
  pointer: {
    DOM: { x: number, y: number }
    canvas: { x: number, y: number }
  }
}

interface Props {
  className?: string
  children?: React.ReactNode
}

function Chart (props: Props) {
  const selectedIds = useMainStore((state) => state.selectedIds)
  const setSelectedIds = useMainStore((state) => state.setSelected)

  const data = useMainStore((state) => state.data)

  const entities = useMainStore((state) => state.entities)
  const links = useMainStore((state) => state.links)

  const shapes = useMainStore((state) => state.shapes)
  const setSelectedShapeIds = useMainStore((state) => state.setSelectedShapeIds)

  const network = useMainStore((state) => state.network)
  const setNetwork = useMainStore((state) => state.setNetwork)
  const getHistory = useMainStore((state) => state.getEntityHistory)
  const update = useMainStore((state) => state.updateEntity)
  const storePositions = useMainStore((state) => state.storePositions)

  const setLayout = useAppStore((state) => state.setLayout)
  const mapMode = useAppStore((state) => state.showMap)

  const layout = useAppStore((state) => state.layout)
  const layoutId = useAppStore((state) => state.layoutId)
  const interaction = useAppStore((state) => state.interaction)

  const options = useMemo(() => {
    const selection = selectionOptions(viewService.getTheme().Primary)
    const opts = {
      interaction: { ...interaction, hover: true, hoverConnectedEdges: false },
      layout,
      edges: {
        ...selection.edges,
        arrowStrikethrough: false,
        physics: true,
        length: 100,
        font: {
          multi: 'html',
          background: 'white',
          strokeWidth: 0
        }
      },
      nodes: {
        ...selection.nodes,
        font: {
          multi: 'html',
          background: 'white',
          strokeWidth: 0,
          // Close below the ring of a selected entity
          vadjust: -9
        }
      },
      physics: {
        timestep: 0.6,
        stabilization: {
          enabled: true,
          iterations: 200
        },
        solver: 'barnesHut',
        barnesHut: {
          gravitationalConstant: -7000,
          springConstant: 0.02,
          springLength: 150,
          avoidOverlap: 1
        },
        forceAtlas2Based: {
          gravitationalConstant: -200,
          avoidOverlap: 1
        }
      }
    } satisfies Options
    return opts
  }, [layout, interaction])

  const select = useCallback((startX: number, endX: number, startY: number, endY: number, ctxMenu: boolean) => {
    if (network && data) {
      let selection = [] as string[]
      if (ctxMenu) {
        selection = selectedIds
      }

      const toSelect = data.nodes.get().reduce<string[]>(
        (selected, { id }) => {
          const { x, y } = network.getPositions(id)[id]
          return (startX <= x && x <= endX && startY <= y && y <= endY)
            ? selected.concat(id as string)
            : selected
        }, []
      )

      const isSubSet = isSubSetOf(toSelect, selection)
      if (selectedIds.length === 0 || !(ctxMenu && isSubSet)) {
        // Only the relations that are in the rectangle, with both their ends, and not all the relations of the nodes
        const inside = new Set(toSelect)
        const edgesInside = data.edges.get()
          .filter(e => e.hidden !== true && inside.has(e.from as string) && inside.has(e.to as string))
          .map(e => e.id as string)
        network.setSelection({ nodes: toSelect, edges: edgesInside }, { highlightEdges: false })
        const { nodes, edges } = network.getSelection() as { nodes: string[], edges: string[] }
        setSelectedIds([...nodes, ...edges])
        // The shapes in the rectangle are selected with the nodes
        if (!ctxMenu) {
          const rect = { left: startX, right: endX, top: startY, bottom: endY }
          setSelectedShapeIds(shapes.filter(shape => intersectsRect(shape, rect)).map(shape => shape.Id))
        }
      }
    }
  }, [network, data, selectedIds, setSelectedIds, shapes, setSelectedShapeIds])

  useEffect(() => {
    if (network) {
      try {
        if (areArraysEqualSets(selectedIds, [...network.getSelectedNodes(), ...network.getSelectedEdges()])) {
          return
        }

        // What was just added is written to the chart after this, so it is written now to be selected with the rest
        flushChart()
        const wanted = new Set(selectedIds)
        network.setSelection({
          nodes: (data.nodes.getIds() as string[]).filter(id => wanted.has(id)),
          edges: (data.edges.getIds() as string[]).filter(id => wanted.has(id))
        }, { highlightEdges: false })
      } catch (error) {
        console.error(error)
      }
    }
  }, [network, data, selectedIds])

  const edgelayout = useRef<Record<string, Edge['smooth'] | null>>({})
  useEffect(() => {
    if (network) {
      try {
        if (options.layout.hierarchical !== false) {
          data.edges.forEach(e => {
            if (e.id != null) {
              edgelayout.current[e.id] = e.smooth
              data.edges.getDataSet().updateOnly({ id: e.id, smooth: false })
            }
          })
        } else {
          data.edges.forEach(e => {
            const saved = e.id != null ? edgelayout.current[e.id] : undefined
            if (e.id != null && saved) {
              data.edges.getDataSet().updateOnly({ id: e.id, smooth: saved })
              edgelayout.current[e.id] = null
            }
          })
        }

        network.setOptions(options)
      } catch (error) {
        console.error('Failed to set options', error)
      }
    }
  }, [options, data, network, setLayout])

  const stabilizing = useRef(false)
  useEffect(() => {
    if (network) {
      const dataset = data.nodes.getDataSet()
      if (layoutId === 'Dynamic') {
        data.nodes.forEach(n => {
          dataset.updateOnly({ id: n.id!, fixed: false })
        })
        stabilizing.current = true
      } else if (stabilizing.current) {
        storePositions()
        data.nodes.forEach(n => {
          dataset.updateOnly({ id: n.id!, fixed: true })
        })
      }

      if (layoutId !== 'reset') {
        network.once('stabilized', () => {
          storePositions()
          data.nodes.forEach(n => {
            dataset.updateOnly({ id: n.id!, fixed: true })
          })
          setLayout('reset')
        })
      }
    }
  }, [options, data, network, storePositions, setLayout, layoutId])

  const networkNode = useRef<HTMLDivElement>(null)
  const { finishNodeDrag, dropShape } = useShapes(networkNode, network, data)
  useLinkDrawing(networkNode, network, data)
  useFocusHighlight(network)
  useSelectionStyle(network)
  useLayoutEffect(() => {
    if (networkNode.current == null) {
      return
    }

    const container = networkNode.current
    restoreMissingPointerDown()
    const n = new Network(container, data, {})
    alignLabelBackgrounds(n)
    // Before the arrows are placed, since they end at the border of the icon
    roundIconBorders(n)
    alignArrowEnds(n)
    drawArrowsWithLines(n)
    squareDashes(n)
    // The context menu sends its clicks as events on the page, they are passed on to the chart
    const onContextMenuClick = (e: Event) => {
      const { detail } = e as CustomEvent<{ x: number, y: number, button: number }>
      const bounds = container.getBoundingClientRect()
      container.dispatchEvent(new CustomEvent('mouseup', {
        detail: {
          x: detail.x - bounds.x,
          y: detail.y - bounds.y,
          button: detail.button,
          type: 'customclick'
        }
      }))
    }
    document.body.addEventListener('contextMenuClick', onContextMenuClick)
    setNetwork(n)

    return () => {
      document.body.removeEventListener('contextMenuClick', onContextMenuClick)
      setNetwork(undefined)
      n.destroy()
    }
  }, [data, networkNode, setNetwork])

  useLayoutEffect(() => {
    if (network) {
      const onSelect = (event: { nodes: string[], edges: string[] }) => {
        const { nodes, edges } = event
        setSelectedIds([...nodes, ...edges])
      }
      const onDragStart = (params: ClickEvent) => {
        for (const id of params.nodes) {
          data.nodes.getDataSet().updateOnly({ id, fixed: false })
        }
      }
      const onDragEnd = (params: ClickEvent) => {
        const pos = network.getPositions(params.nodes)
        const positionUpdate = [] as IEntity[]
        for (const id of params.nodes) {
          const { x, y } = pos[id]
          data.nodes.getDataSet().updateOnly({ id, fixed: true, x, y })

          getHistory(id)?.filter(e => e.PosX !== x || e.PosY !== y).forEach(e => {
            positionUpdate.push(produce(e, draft => {
              draft.PosX = x
              draft.PosY = y
            }))
          })
        }
        // The shapes that were selected with the nodes have moved with them, and are saved in the same step
        const shapeUpdates = finishNodeDrag()
        if (shapeUpdates.length > 0) {
          internalUpdate(true, positionUpdate, [], shapeUpdates)
        } else {
          update(...positionUpdate)
        }
      }

      network.on('select', onSelect)
      network.on('dragStart', onDragStart)
      network.on('dragEnd', onDragEnd)
      return () => {
        network.off('select', onSelect)
        network.off('dragStart', onDragStart)
        network.off('dragEnd', onDragEnd)
      }
    }
  }, [network, data, setSelectedIds, update, getHistory, finishNodeDrag])

  const onDragOver = useCallback((event: DragEvent) => {
    if (isEntityDrag(event)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    } else if (isShapeDrag(event)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const onDrop = useCallback((event: DragEvent) => {
    if (isShapeDrag(event)) {
      event.preventDefault()
      const type = draggedShapeType(event)
      if (type != null && networkNode.current != null && network != null) {
        const offset = networkNode.current.getBoundingClientRect()
        dropShape(type, network.DOMtoCanvas({ x: event.clientX - offset.x, y: event.clientY - offset.y }))
      }
      return
    }

    if (!isEntityDrag(event)) {
      return
    }
    event.preventDefault()
    if (networkNode.current == null) {
      dropEntity(null)
      return
    }
    const offset = networkNode.current.getBoundingClientRect()
    dropEntity(network?.DOMtoCanvas({ x: event.clientX - offset.x, y: event.clientY - offset.y }) ?? null)
  }, [network, dropShape])

  // A right click keeps the selection when it is part of it. A shape was already selected when the button was pressed
  const selectAt = useCallback<PointCallback>((id, point) => {
    if (id != null) {
      if (!selectedIds.includes(id)) {
        setSelectedIds([id])
        setSelectedShapeIds([])
      }
      return
    }
    // The menu is for the shape under the mouse. A right click while a menu is open comes here and not to the shapes,
    // so the shape is selected here when it was not
    const scale = network?.getScale() ?? 1
    const shape = [...shapes].reverse().find(s => containsPoint(s, point, 6 / scale))
    if (shape != null) {
      if (!useMainStore.getState().selectedShapeIds.includes(shape.Id)) {
        setSelectedIds([])
        setSelectedShapeIds([shape.Id])
      }
      return
    }
    setSelectedIds([])
    setSelectedShapeIds([])
  }, [network, selectedIds, setSelectedIds, setSelectedShapeIds, shapes])

  useMultiselect(networkNode, network, select, selectAt)

  useLayoutEffect(() => {
    if (network) {
      network.redraw()
    }
  }, [network, mapMode])

  useKeyDown(() => {
    setSelectedIds([...Object.keys(entities), ...Object.keys(links)])
    setSelectedShapeIds(shapes.map(shape => shape.Id))
  }, networkNode, ['KeyA'], true)

  return (
    <div className={props.className}>
      <div className="m:h-full m:w-full m:absolute m:pointer-events-none m:z-10">
        {props.children}
      </div>
      <div className="m:h-full m:w-full m:relative" onDragOver={onDragOver} onDrop={onDrop}>
        <div className="m:h-full m:w-full m:outline-hidden m:[&_.vis-network]:outline-hidden" id="m-chart" ref={networkNode}>
          <ContentRenderer />
        </div>
        <ShapeTextEditor network={network} />
      </div>
    </div>
  )
}

export default Chart
