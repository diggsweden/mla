// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type DataInterfaceEdges } from 'vis-network'
import useMainStore from '../../../store/main-store'
import { memo, useEffect, useEffectEvent, useMemo } from 'react'
import { isActive, isSelected, mapToEdge } from '../../../utils/vis-data-utils'
import useAppStore from '../../../store/app-store'
import type { ILink } from '../../../interfaces/data-models'
import viewService from '../../../services/viewService'
import { type Batched, type Item, queueRemove, queueUpdate } from './chart-batch'

interface Props {
  link: ILink
  data: DataInterfaceEdges
  // How many links there are between the same two entities, which makes them curve so that each is seen
  count: number
}

function ChartEdge(props: Props) {
  const link = props.link

  const getEntity = useMainStore(state => state.getCurrentEntity)
  const date = useMainStore(state => state.currentDate)
  const historyMode = useAppStore(state => state.historyMode)
  const selectedView = useAppStore(state => state.thingViewConfiguration[link.TypeId])

  const from = useMemo(() => link != null ? getEntity(link?.FromEntityId + link?.FromEntityTypeId, date.DateFrom) : null, [getEntity, link, date])
  const to = useMemo(() => link != null ? getEntity(link?.ToEntityId + link?.ToEntityTypeId, date.DateFrom) : null, [getEntity, link, date])

  const view = useMemo(() => {
    return { ...viewService.getDefaultView(link.TypeId, link.GlobalType), ...selectedView }
  }, [link, selectedView])

  // Only whether this one is selected, or one of its ends when it is shown, so that a change of the selection draws
  // again only what it changes
  const shown = view.Show ?? true
  const selected = useMainStore(state => link != null && from != null && to != null &&
    (isSelected(link, state.selectedIds) || (shown && (isSelected(from, state.selectedIds) || isSelected(to, state.selectedIds)))))

  const active = useMemo(() => {
    if (link != null && from != null && to != null) {
      return selected || (isActive(link, date) && isActive(from, date) && isActive(to, date))
    }

    return false
  }, [link, date, selected, from, to])

  const count = props.count
  const edge = useMemo(() => {
    return (link) ? mapToEdge(link, selected, active, historyMode, count, view) : null
  }, [link, selected, active, historyMode, count, view])

  useEffect(() => {
    if (edge == null) {
      return
    }
    queueUpdate(props.data.getDataSet() as unknown as Batched, edge as Item)
  }, [edge, props.data])

  // Remove the edge from the chart when unmounting, not each time the edge changes
  const removeEdge = useEffectEvent(() => {
    if (edge != null) {
      queueRemove(props.data.getDataSet() as unknown as Batched, edge.id!)
    }
  })
  useEffect(() => {
    return () => { removeEdge() }
  }, [])

  return <></>
}

// Drawn again only when its own link changes, and not for each change of the others
export default memo(ChartEdge)
