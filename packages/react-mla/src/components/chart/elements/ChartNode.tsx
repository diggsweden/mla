// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type DataInterfaceNodes } from 'vis-network'
import useMainStore from '../../../store/main-store'
import viewService, { type IIcon } from '../../../services/viewService'
import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { isActive, isSelected, mapToNode } from '../../../utils/vis-data-utils'
import useAppStore from '../../../store/app-store'
import type { IEntity } from '../../../interfaces/data-models'
import { type Batched, type Item, queueRemove, queueUpdate } from './chart-batch'

interface Props {
  entity: IEntity
  data: DataInterfaceNodes
}

function ChartNode (props: Props) {
  const entity = props.entity

  const date = useMainStore(state => state.currentDate)
  const historyMode = useAppStore(state => state.historyMode)
  const viewConfig = useAppStore(state => state.currentViewConfiguration)
  const selectedView = useAppStore(state => state.thingViewConfiguration[entity.TypeId])
  const [icon, setIcon] = useState(undefined as IIcon | undefined)

  // Only whether this one is selected, so that a change of the selection draws again only what it changes
  const selected = useMainStore(state => entity != null && isSelected(entity, state.selectedIds))

  const active = useMemo(() => {
    return entity != null ? selected || isActive(entity, date) : false
  }, [entity, date, selected])

  const iconId = useRef('')
  useEffect(() => {
    if (entity) {
      const asyncUpdateIcon = async () => {
        const newIcon = await viewService.getIconByRule(entity, viewConfig)
        if (newIcon != null && newIcon?.id !== iconId.current) {
          setIcon(newIcon)
          iconId.current = newIcon.id
        }
      }
      void asyncUpdateIcon()
    }
  }, [entity, viewConfig])

  const view = useMemo(() => {
    return { ...viewService.getDefaultView(entity.TypeId, entity.GlobalType), ...selectedView }
  }, [entity, selectedView])

  const node = useMemo(() => {
    if (entity == null) {
      return null
    }

    return mapToNode(entity, icon, selected, active, historyMode, viewConfig, view)
  }, [entity, historyMode, icon, selected, active, viewConfig, view])

  useEffect(() => {
    if (node == null || entity == null) {
      return
    }
    queueUpdate(props.data.getDataSet() as unknown as Batched, node as Item)
  }, [entity, icon, node, props.data])

  // Remove the node from the chart when unmounting, not each time the node changes
  const removeNode = useEffectEvent(() => {
    if (node != null) {
      queueRemove(props.data.getDataSet() as unknown as Batched, node.id!)
    }
  })
  useEffect(() => {
    return () => { removeNode() }
  }, [])

  return <></>
}

// Drawn again only when its own entity changes, and not for each change of the others
export default memo(ChartNode)
