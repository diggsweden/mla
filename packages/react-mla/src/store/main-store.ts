// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { create } from 'zustand'

import type { IEntity, IEvent, IEventLink, IHistory, ILink, IPhaseEvent, ITimeSpan } from '../interfaces/data-models'
import { mergeContext } from '../utils/context'
import useAppStore from './app-store'
import { type DataInterfaceEdges, type DataInterfaceNodes, type Edge, type Network, type Node } from 'vis-network'
import { DataSet } from 'vis-data'
import { produce } from 'immer'
import { internalAdd, internalRemove, internalRemoveEvents, internalSetEvents, internalUpdate, internalUpdateLabels, redoChange, undoChange, updateSelected } from './internal-actions'
import { computeLinks, filterEvents } from '../utils/event-utils'
import type { IEventFilter } from '../interfaces/configuration/event-operations'
import { DateTime } from 'luxon'
import { fixDate, removeInternals } from '../utils/date'
import type { IGeoFeature } from '../interfaces/data-models/geo'
import type { IShape } from '../interfaces/data-models/shape'
import { parseShapes } from '../utils/shape-parse'
import useAnalysisStore, { type AnalysisFile } from './analysis-store'

export type IntervalType = 'day' | 'week' | 'month' | 'custom'

type HistoryAction = 'ADD' | 'UPDATE' | 'REMOVE'
export interface IChangeSet {
  entities: IEntity[]
  links: ILink[]
  shapes: IShape[]
  events: IEvent[]
}

export interface IChange {
  action: HistoryAction
  from: IChangeSet
  to: IChangeSet
}

// Changes that are made together, as a merge, are undone and redone together
export type IChangeHistory = IChange | { action: 'GROUP', changes: IChange[] }

export interface MainState {
  entities: Record<string, IEntity[]>
  links: Record<string, ILink[]>

  events: Record<string, IEvent>
  eventFilters: Record<string, IEventFilter[] | undefined>
  computedLinks: IEventLink[]

  phaseEvents: IPhaseEvent[]
  geoFeatures: IGeoFeature[]

  shapes: IShape[]
  selectedShapeIds: string[]
  setSelectedShapeIds: (ids: string[]) => void
  // The shapes that are added are selected
  addShapes: (...shapes: IShape[]) => void
  updateShapes: (...shapes: IShape[]) => void
  removeShapes: (...shapes: IShape[]) => void

  dirty: boolean

  currentDate: ITimeSpan
  interval: IntervalType
  minDate: DateTime
  maxDate: DateTime
  setInterval: (interval: IntervalType) => ITimeSpan
  setDate: (date: DateTime, isToDate?: boolean) => ITimeSpan
  setDateAndTime: (date: DateTime) => ITimeSpan
  setTimespan: (timespan: ITimeSpan) => ITimeSpan
  storePositions: () => void

  context: string
  setContext: (ctx: string) => void

  selectedEntities: IEntity[]
  selectedLinks: ILink[]
  selectedIds: string[]

  network: Network | undefined
  setNetwork: (network: Network | undefined) => void
  data: { nodes: DataInterfaceNodes, edges: DataInterfaceEdges }

  setEvent: (...events: IEvent[]) => void
  removeEvent: (...events: IEvent[]) => void
  updateComputedLinks: () => void
  setEventFilter: (filter: Record<string, IEventFilter[] | undefined>) => void

  getEntity: (entityId: string, internalId: string) => IEntity | undefined
  getCurrentEntity: (entityId: string, date?: DateTime) => IEntity | undefined
  getEntityHistory: (entityId: string) => IEntity[] | undefined

  addEntity: (...entities: IEntity[]) => void
  updateEntity: (...entity: IEntity[]) => void
  removeEntity: (...entity: IEntity[]) => void

  getLink: (linkId: string, internalId: string) => ILink | undefined
  getCurrentLink: (linkId: string, date?: DateTime) => ILink | undefined
  getLinkHistory: (linkId: string) => ILink[] | undefined

  addLink: (...links: ILink[]) => void
  updateLink: (...links: ILink[]) => void
  removeLink: (...links: ILink[]) => void

  setPhaseEvent: (event: IPhaseEvent) => void
  removePhaseEvent: (event: IPhaseEvent) => void

  setGeoFeature: (feature: IGeoFeature) => void
  removeGeoFeature: (feature: IGeoFeature) => void

  setSelected: (selectedIds: string[]) => void

  setDirty: (isDirty: boolean) => void
  save: () => string
  open: (json: string) => void

  history: IChangeHistory[]
  historyPosition: number
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
}

// The version of a thing that is valid at the date, the versions are sorted by their start date
function pickCurrent<T extends IHistory> (versions: T[] | undefined, date: DateTime): T | undefined {
  if (versions == null || versions.length === 0) {
    return undefined
  }

  // A version without a start has been valid since before the others, so the search goes on past it
  let found = versions[0]
  for (const version of versions) {
    if (version.DateFrom != null && version.DateFrom > date) {
      break
    }
    found = version
  }

  return found
}

const useMainStore = create<MainState>((set, get) => ({
  entities: {},
  links: {},
  computedLinks: [],
  events: {},
  eventFilters: {},
  phaseEvents: [],
  geoFeatures: [],
  shapes: [],
  selectedShapeIds: [],
  dirty: false,

  interval: 'day',
  currentDate: {
    DateFrom: DateTime.now().startOf("day"),
    DateTo:DateTime.now().endOf("day")
  },
  maxDate: DateTime.now().startOf("day").plus( { months: 6 }),
  minDate: DateTime.now().startOf("day").minus( { months: 6 }),

  data: {
    nodes: new DataSet<Node, 'id'>(),
    edges: new DataSet<Edge, 'id'>()
  },
  network: undefined,
  setNetwork: (network: Network | undefined) => {
    set(() => ({
      network
    }))
  },

  setInterval: (interval: IntervalType) => {
    let result = get().currentDate

    set((state) => {
      let fromDate = state.currentDate.DateFrom
      let toDate = state.currentDate.DateTo
      switch (interval) {
        case 'day': 
          fromDate = fromDate.startOf("day")
          toDate = fromDate.endOf("day")
          break
        case 'week':
          fromDate = fromDate.startOf("week")
          toDate = fromDate.endOf("week")
          break
        case 'month':
          fromDate = fromDate.startOf("month")
          toDate = fromDate.endOf("month")
          break
      }

      result = {
        DateFrom: fromDate,
        DateTo: toDate
      }

      return ({
        interval,
        currentDate: result
      })
    })

    get().updateComputedLinks()
    return result
  },
  setDate: (date: DateTime, isToDate = false) => {
    let result = get().currentDate
    if (!isToDate) {
      date = date.startOf("day")
    } else {
      date = date.endOf("day")
    }
    set((state) => {
      const diff = state.currentDate.DateTo.diff(state.currentDate.DateFrom)
      if (!isToDate) {
        const toDate =  date.plus(diff)
        result = {
          DateFrom: date,
          DateTo: toDate.endOf("day")
        }
      } else {
        const fromDate = date.minus(diff)
        result = {
          DateFrom: fromDate.startOf("day"),
          DateTo: date
        }
      }
      return ({
        currentDate: result
      })
    })

    get().updateComputedLinks()
    return result
  },
  setDateAndTime: (date: DateTime) => {
    let result = get().currentDate
    set((state) => {
      const diff = state.currentDate.DateTo.diff(state.currentDate.DateFrom)
      const toDate = date.plus(diff)
      result = {
        DateFrom: date,
        DateTo: toDate
      }
      return ({
        currentDate: result
      })
    })

    get().updateComputedLinks()
    return result
  },
  setTimespan: (time: ITimeSpan) => {
    const result = {
      DateFrom: time.DateFrom.startOf("day"),
      DateTo: time.DateTo.endOf("day")
    }

    set(() => ({
      currentDate: result,
      interval: 'custom'
    }))

    get().updateComputedLinks()
    return result
  },
  storePositions: () => {
    const { network, data, entities } = get()
    const update = [] as IEntity[]
    if (network) {
      network.storePositions()
      data.nodes.getDataSet().forEach(n => {
        n.fixed = true
        if (n.id == null) {
          return
        }
        const id = n.id
        for (const e of entities[id]) {
          if (e.PosX !== n.x || e.PosY !== n.y) {
            update.push(produce(e, draft => {
              draft.PosX = n.x
              draft.PosY = n.y
            }))
          }
        }
      })
    }

    internalUpdate(true, update, [])
  },
  getEntity: (entityId: string, internalId: string): IEntity | undefined => {
    const existing = get().entities[entityId]
    if (existing == null) {
      return undefined
    }

    return existing.find(x => x.InternalId === internalId)
  },
  getCurrentEntity: (entityId: string, date?: DateTime): IEntity | undefined => {
    return pickCurrent(get().entities[entityId], date ?? get().currentDate.DateFrom)
  },
  getEntityHistory: (entityId: string): IEntity[] => {
    return get().entities[entityId]
  },
  addEntity: (...entities: IEntity[]) => {
    internalAdd(true, entities, [], true)
  },
  updateEntity: (...entities: IEntity[]) => {
    internalUpdate(true, entities, [])
  },
  removeEntity: (...entities: IEntity[]) => {
    internalRemove(true, entities, [])
  },
  getLink: (linkId: string, internalId: string): ILink | undefined => {
    const existing = get().links[linkId]
    if (existing == null || existing.length === 0) {
      return undefined
    }

    return existing.find(x => x.InternalId === internalId)
  },
  getCurrentLink: (linkId: string, date?: DateTime): ILink | undefined => {
    return pickCurrent(get().links[linkId], date ?? get().currentDate.DateFrom)
  },
  getLinkHistory: (linkId: string): ILink[] => {
    return get().links[linkId]
  },
  addLink: (...links: ILink[]) => {
    internalAdd(true, [], links, true)
  },
  updateLink: (...links: ILink[]) => {
    internalUpdate(true, [], links)
  },
  removeLink: (...links: ILink[]) => {
    internalRemove(true, [], links)
  },

  setEvent: (...events: IEvent[]) => {
    internalSetEvents(true, events)
  },
  removeEvent: (...events: IEvent[]) => {
    internalRemoveEvents(true, events)
  },
  setEventFilter: (filter: Record<string, IEventFilter[] | undefined>) => {
    set(() => ({
      eventFilters: filter
    }))
    get().updateComputedLinks()
  },
  updateComputedLinks: () => {
    const historyMode = useAppStore.getState().historyMode
    set((state) => {
      const filtered = [] as IEvent[]
      Object.values(state.events).forEach(ev => {
        if (state.eventFilters[ev.TypeId] != null) {
          filtered.push(...filterEvents(state.eventFilters[ev.TypeId]!, ev))
        } else {
          filtered.push(ev)
        }
      })
      return ({
        computedLinks: computeLinks(filtered, historyMode ? state.currentDate : undefined)
      })
    })
  },

  selectedEntities: [],
  selectedLinks: [],
  selectedIds: [],
  setSelected: (selectedIds: string[]) => {
    useAppStore.getState().setSelectedGeoFeature(undefined)
    updateSelected(selectedIds);
  },

  setSelectedShapeIds: (ids: string[]) => {
    set(() => ({ selectedShapeIds: ids }))
  },
  addShapes: (...shapes: IShape[]) => {
    internalAdd(true, [], [], true, shapes)
  },
  updateShapes: (...shapes: IShape[]) => {
    internalUpdate(true, [], [], shapes)
  },
  removeShapes: (...shapes: IShape[]) => {
    internalRemove(true, [], [], shapes)
  },

  setPhaseEvent: (event: IPhaseEvent) => {
    set((state) => {
      let update = state.phaseEvents.filter(e => e.Id !== event.Id)
      if (event.Description && event.Description.length > 0) {
        const ev = produce(event, draft => {
          draft.Date = fixDate(event.Date)!
        })
        update = [ev, ...update].sort((a, b) => (a.Date.diff(b.Date).milliseconds))
      }

      return ({
        dirty: true,
        phaseEvents: update
      })
    })
  },
  removePhaseEvent: (event: IPhaseEvent) => {
    set((state) => ({
      dirty: true,
      phaseEvents: state.phaseEvents.filter(e => e.Id !== event.Id)
    }))
  },
  setGeoFeature: (feature: IGeoFeature) => {
    set((state) => ({
      geoFeatures: [feature, ...state.geoFeatures.filter(x => x.Id !== feature.Id)],
      dirty: true
    }))
  },
  removeGeoFeature(feature: IGeoFeature) {
    set((state) => ({
      geoFeatures: state.geoFeatures.filter(x => x.Id !== feature.Id),
      dirty: true
    }))
  },

  save: () => {
    set(() => ({
      dirty: false
    }))

    const file = {
      Entities: Object.values(get().entities).flat().map(x => removeInternals(x)),
      Links: Object.values(get().links).flat().map(x => removeInternals(x)),
      Events: Object.values(get().events),
      PhaseEvents: Object.values(get().phaseEvents),
      GeoFeatures: Object.values(get().geoFeatures),
      Shapes: get().shapes,
      // Left out when the analysis views have not been used, so that the file is unchanged
      Analysis: useAnalysisStore.getState().serialize(),
      context: get().context
    }

    const json = JSON.stringify(file, null, 4)
    return json
  },
  open: (json: string) => {
    const parsed = JSON.parse(json) as { Entities: IEntity[], Links: ILink[], PhaseEvents: IPhaseEvent[], Events: IPhaseEvent[] | IEvent[], GeoFeatures: IGeoFeature[], Shapes?: unknown, Analysis?: AnalysisFile, context: string }

    internalAdd(false, parsed.Entities, parsed.Links, false, parseShapes(parsed.Shapes))

    if (parsed.Events) {
      // Handle old files where phaseEvents was event
      if (parsed.Events.some(e => (e as IPhaseEvent).Description != null)) {
        parsed.PhaseEvents = parsed.Events as IPhaseEvent[]
      } else {
        internalSetEvents(false, parsed.Events as IEvent[])
      }
    }

    if (parsed.PhaseEvents) {
      parsed.PhaseEvents.forEach(f => {
        get().setPhaseEvent({
          Id: f.Id,
          Description: f.Description,
          Date: f.Date,
          Color: typeof f.Color === 'string' ? f.Color : undefined
        })
      })
    }

    if (parsed.GeoFeatures) {
      parsed.GeoFeatures.forEach(f => {
        get().setGeoFeature(f)
      })
    }

    if (parsed.Analysis != null && typeof parsed.Analysis === 'object') {
      useAnalysisStore.getState().load(parsed.Analysis)
    }

    set((state) => ({
      context: parsed.context ? mergeContext(parsed.context, state.context) : state.context
    }))

    useAppStore.getState().setTab('start')
  },
  setDirty: (isDirty: boolean) => {
    set(() => ({
      dirty: isDirty
    }))
  },

  context: '',
  setContext: (ctx: string) => {
    set(() => ({
      context: ctx
    }))
  },

  history: [],
  historyPosition: 0,
  canUndo: false,
  canRedo: false,
  undo: () => {
    if (!get().canUndo) {
      return
    }

    const nextIdx = get().historyPosition + 1
    undoChange(get().history[get().historyPosition])

    set((state) => ({
      canUndo: nextIdx < state.history.length,
      canRedo: true,
      historyPosition: nextIdx
    }))
  },
  redo: () => {
    if (!get().canRedo) {
      return
    }

    const nextIdx = get().historyPosition - 1
    redoChange(get().history[nextIdx])

    set(() => ({
      canRedo: nextIdx > 0,
      canUndo: true,
      historyPosition: nextIdx
    }))
  }
}))

// The labels of the things depend on the selected view
useAppStore.subscribe((state, previous) => {
  if (state.currentViewConfiguration !== previous.currentViewConfiguration) {
    internalUpdateLabels()
  }
})

export default useMainStore
