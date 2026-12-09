// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type WritableDraft, produce } from 'immer'
import type { DateTime } from 'luxon'
import type { IChartBase, IEntity, IEvent, IHistory, ILink } from '../interfaces/data-models'
import type { IShape } from '../interfaces/data-models/shape'
import configService from '../services/configurationService'
import { generateUUID, getId, isLinked, mergeProps } from '../utils/utils'
import useMainStore, { type IChange, type IChangeHistory, type IChangeSet, type MainState } from './main-store'
import { setPositions } from '../utils/vis-data-utils'
import viewService from '../services/viewService'
import { fixDate } from '../utils/date'
import { assignLinks } from '../utils/event-utils'
import i18n from 'i18next'

const MAX_HISTORY = 20

function updateProps (draft: WritableDraft<IChartBase>) {
  if (draft.InternalId == null) {
    draft.InternalId = generateUUID()
  }
  draft.DateFrom = fixDate(draft.DateFrom)
  draft.DateTo = fixDate(draft.DateTo)
  Object.assign(draft, viewService.getLabels(draft))
}

function hasDifferentLabel (b1: IChartBase, b2: IChartBase) {
  return b1.LabelShort !== b2.LabelShort || b1.LabelLong !== b2.LabelLong || b1.LabelChart !== b2.LabelChart
}

// A version without a start comes first, as it has been valid since before the others
const sortByDate = (a: IHistory, b: IHistory) => {
  if (a.DateFrom == null || b.DateFrom == null) {
    return (a.DateFrom == null ? 0 : 1) - (b.DateFrom == null ? 0 : 1)
  }
  return a.DateFrom.diff(b.DateFrom).milliseconds
}

function sameDate (a?: DateTime, b?: DateTime) {
  return a === b || (a != null && b != null && a.equals(b))
}

// The time line of the chart has to show everything that has a date
interface DateRange {
  min: DateTime
  max: DateTime
}

function widen (range: DateRange, thing: IChartBase) {
  if (thing.DateFrom != null && thing.DateFrom < range.min) {
    range.min = thing.DateFrom.startOf('day')
  }

  if (thing.DateTo != null && thing.DateTo > range.max) {
    range.max = thing.DateTo.endOf('day')
  }
}

// Adds a new version of a thing. A version with the same id or the same dates is replaced, and keeps the properties it has that the new one lacks
function addVersion<T extends IChartBase> (existing: T[] | undefined, version: T, name: string): T[] {
  if (existing == null) {
    return [version]
  }

  const found = existing.find(x => x.InternalId === version.InternalId || (sameDate(x.DateFrom, version.DateFrom) && sameDate(x.DateTo, version.DateTo)))
  if (found === undefined) {
    return [...existing, version].sort(sortByDate)
  }

  console.warn(`There is already a ${name} with this id and date, overwriting`)
  const replacement = produce(version, draft => {
    draft.InternalId = found.InternalId
    draft.Properties = mergeProps(found.Properties, version.Properties)
    updateProps(draft)
  })
  return [replacement, ...existing.filter(x => x.InternalId !== replacement.InternalId)].sort(sortByDate)
}

function replaceVersion<T extends IChartBase> (existing: T[], version: T): T[] {
  return [version, ...existing.filter(x => x.InternalId !== version.InternalId)].sort(sortByDate)
}

const noChange = (): IChangeSet => ({ entities: [], links: [], shapes: [], events: [] })

// The changes of a group that is being made, they become one step in the history when the group is done
let group: IChange[] | undefined

// Makes the changes in one step of the history, so that they are undone and redone together
export function inHistoryGroup (makeChanges: () => void) {
  if (group != null) {
    makeChanges()
    return
  }

  const changes: IChange[] = []
  group = changes
  try {
    makeChanges()
  } finally {
    group = undefined
    if (changes.length > 0) {
      useMainStore.setState(state => produce(state, draft => {
        addToHistory(draft, changes.length === 1 ? changes[0] : { action: 'GROUP', changes })
      }))
    }
  }
}

function pushHistory (draft: WritableDraft<MainState>, change: IChange) {
  if (group != null) {
    group.push(change)
  } else {
    addToHistory(draft, change)
  }
}

// A change replaces the changes that were undone, so that undo and redo follow the new changes
function addToHistory (draft: WritableDraft<MainState>, change: IChangeHistory) {
  draft.history.splice(0, draft.historyPosition)
  draft.history.unshift(change)
  draft.historyPosition = 0
  draft.canRedo = false
  draft.canUndo = true

  if (draft.history.length > MAX_HISTORY) {
    draft.history.length = MAX_HISTORY
  }
}

// A shape with an id that is already there replaces it
function mergeShapes (existing: IShape[], added: IShape[]): IShape[] {
  const replacements = new Map(added.map(s => [s.Id, s]))
  const known = new Set(existing.map(s => s.Id))
  return [
    ...existing.map(s => replacements.get(s.Id) ?? s),
    ...added.filter(s => !known.has(s.Id))
  ]
}

export const updateSelected = (selectedIds?: string[]) => {
  useMainStore.setState(state => {
    const ids = selectedIds ?? state.selectedIds
    return {
      selectedIds: ids,
      selectedEntities: ids.map(id => state.getCurrentEntity(id)).filter((e): e is IEntity => e !== undefined),
      selectedLinks: ids.map(id => state.getCurrentLink(id)).filter((l): l is ILink => l !== undefined)
    }
  })
}

// Gives back what was added, with the internal ids it got
export const internalAdd = (addHistory: boolean, entities: IEntity[], links: ILink[], setSelected = false, shapes: IShape[] = []): { entities: IEntity[], links: ILink[] } => {
  const addedEntities: IEntity[] = []
  const addedLinks: ILink[] = []
  useMainStore.setState(state => {
    const range: DateRange = { min: state.minDate, max: state.maxDate }

    const stateUpEntities = produce(state.entities, stateDraft => {
      const n = state.network
      if (n != null && entities.some(e => e.PosX == null || e.PosY == null)) {
        entities = setPositions(n, entities, links)
      }

      for (let entity of entities) {
        const config = configService.getEntityConfiguration(entity.TypeId, entity.GlobalType)
        if (config == null) {
          console.error('Could not map, skipping', entity)
          continue
        }

        if (config.Internal === true) {
          continue
        }

        entity = produce(entity, draft => {
          updateProps(draft)

          // Show on map
          if (entity.Coordinates) {
            draft.ShowOnMap = true
          }

          // Align global type
          draft.TypeId = config.TypeId
        })

        widen(range, entity)
        addedEntities.push(entity)
        stateDraft[getId(entity)] = addVersion(stateDraft[getId(entity)], entity, 'entity')
      }
    })

    const stateUpLinks = produce(state.links, stateDraft => {
      for (let link of links) {
        const config = configService.getLinkConfiguration(link.TypeId, link.GlobalType)
        if (config == null) {
          console.error('Could not map, skipping', link)
          continue
        }

        if (config.Internal === true) {
          continue
        }

        link = produce(link, draft => {
          updateProps(draft)

          // Align global type
          draft.TypeId = config.TypeId
        })

        widen(range, link)
        addedLinks.push(link)
        stateDraft[getId(link)] = addVersion(stateDraft[getId(link)], link, 'link')
      }
    })

    return produce(state, draft => {
      if (addHistory) {
        pushHistory(draft, {
          action: 'ADD',
          from: noChange(),
          to: { ...noChange(), entities: addedEntities, links: addedLinks, shapes }
        })
      }

      draft.dirty = true
      draft.entities = stateUpEntities
      draft.links = stateUpLinks
      // Only what is new is selected, not what was already in the chart and got another version.
      // When nothing is new, as for a new version of the selected entity, the selection is kept.
      // Added shapes are new, so then only they are selected, and the shapes that were selected are not when something
      // else is added
      const isNew = (id: string) => state.entities[id] == null && state.links[id] == null
      const added = [...entities, ...links].map(x => getId(x)).filter(isNew)
      if (setSelected && (added.length > 0 || shapes.length > 0)) {
        draft.selectedIds = added
        draft.selectedShapeIds = shapes.map(x => x.Id)
      }
      if (shapes.length > 0) {
        draft.shapes = mergeShapes(draft.shapes, shapes)
      }

      draft.minDate = range.min
      draft.maxDate = range.max
    })
  })

  updateSelected()
  return { entities: addedEntities, links: addedLinks }
}

// A change is marked as modified, unless it puts back what was there before, as undo does
export const internalUpdate = (addHistory: boolean, entities: IEntity[], links: ILink[], shapes: IShape[] = [], markModified = true) => {
  useMainStore.setState(state => {
    const range: DateRange = { min: state.minDate, max: state.maxDate }

    const stateUpEntities = produce(state.entities, stateDraft => {
      for (let entity of entities) {
        entity = produce(entity, draft => {
          if (markModified) {
            draft.SourceSystemId = i18n.t('modified')
          }
          updateProps(draft)
        })
        stateDraft[getId(entity)] = replaceVersion(stateDraft[getId(entity)], entity)
        widen(range, entity)
      }
    })

    const stateUpLinks = produce(state.links, stateDraft => {
      for (let link of links) {
        link = produce(link, draft => {
          if (markModified) {
            draft.SourceSystemId = i18n.t('modified')
          }
          updateProps(draft)
        })
        stateDraft[getId(link)] = replaceVersion(stateDraft[getId(link)], link)
        widen(range, link)
      }
    })

    return produce(state, draft => {
      if (addHistory) {
        // What is changed is kept, to be able to go back
        const restoreE = entities.map(e => {
          return produce(draft.entities[getId(e)].find(x => x.InternalId === e.InternalId), () => undefined)!
        })
        const restoreL = links.map(e => {
          return produce(draft.links[getId(e)].find(x => x.InternalId === e.InternalId), () => undefined)!
        })

        const restoreS = shapes.map(x => draft.shapes.find(y => y.Id === x.Id)).filter((x): x is WritableDraft<IShape> => x !== undefined).map(x => ({ ...x }))

        pushHistory(draft, {
          action: 'UPDATE',
          from: { ...noChange(), entities: restoreE, links: restoreL, shapes: restoreS },
          to: { ...noChange(), entities, links, shapes }
        })
      }

      draft.dirty = true
      draft.entities = stateUpEntities
      draft.links = stateUpLinks
      if (shapes.length > 0) {
        draft.shapes = mergeShapes(draft.shapes, shapes)
      }

      draft.minDate = range.min
      draft.maxDate = range.max
    })
  })

  updateSelected()
}

export const internalRemove = (addHistory: boolean, entities: IEntity[], links: ILink[], shapes: IShape[] = []) => {
  useMainStore.setState(state => {
    return produce(state, draft => {
      // The links that are removed with their entities are added to the change, so that undo gives them back
      const change: IChange = {
        action: 'REMOVE',
        from: { ...noChange(), entities, links: [...links], shapes },
        to: noChange()
      }

      for (const entity of entities) {
        let selected = draft.selectedIds

        const existing = draft.entities[getId(entity)] ?? []
        const update = existing.filter(x => x.InternalId !== entity.InternalId)

        if (update.length === 0) {
          const copy = { ...draft.entities }
          delete copy[getId(entity)]
          selected = selected.filter(s => s !== getId(entity))

          // The links of an entity that is gone are removed with it
          const copyLinks = { ...draft.links }

          for (const link of Object.values(draft.links).map(l => l[0])) {
            if (isLinked(entity, link)) {
              state.links[getId(link)]?.forEach(remove => {
                if (!change.from.links.some(l => l.InternalId === remove.InternalId)) {
                  change.from.links.push(remove)
                }
              })

              delete copyLinks[getId(link)]
              selected = selected.filter(s => s !== getId(link))
            }
          }

          draft.selectedIds = selected
          draft.dirty = true
          draft.entities = copy
          draft.links = copyLinks
        } else {
          draft.dirty = true
          draft.entities = { ...draft.entities, [getId(entity)]: update }
        }
      }

      for (const link of links) {
        const existing = draft.links[getId(link)] ?? []
        const update = existing.filter(x => x.InternalId !== link.InternalId)

        if (update.length === 0) {
          draft.selectedIds = draft.selectedIds.filter(s => s !== getId(link))
          delete draft.links[getId(link)]
        } else {
          draft.links = { ...draft.links, [getId(link)]: update }
        }

        draft.dirty = true
      }

      if (shapes.length > 0) {
        const removed = new Set(shapes.map(x => x.Id))
        draft.shapes = draft.shapes.filter(x => !removed.has(x.Id))
        draft.selectedShapeIds = draft.selectedShapeIds.filter(x => !removed.has(x))
        draft.dirty = true
      }

      if (addHistory) {
        pushHistory(draft, change)
      }
    })
  })

  updateSelected()
}

function widenByEvent (draft: WritableDraft<MainState>, event: IEvent) {
  if (event.Date < draft.minDate) {
    draft.minDate = event.Date
  }

  if (draft.maxDate < event.Date) {
    draft.maxDate = event.Date
  }
}

// An event with an id that is already there replaces it. The entities that the events are linked to and that are not
// in the chart are created, in the same change, so that undo removes them with the events
export const internalSetEvents = (addHistory: boolean, newEvents: IEvent[]) => {
  const { events, created } = assignLinks(newEvents, Object.values(useMainStore.getState().entities).flat())
  const added = created.length > 0 ? internalAdd(false, created, []).entities : []

  useMainStore.setState(state => produce(state, draft => {
    const previous: IEvent[] = []
    const set: IEvent[] = []
    for (const e of events) {
      const event = produce(e, eDraft => {
        eDraft.Date = fixDate(e.Date)!
        if (e.Id == null || e.Id === '') {
          eDraft.Id = generateUUID()
        }
      })

      const before = state.events[event.Id]
      if (before != null && !previous.includes(before)) {
        previous.push(before)
      }

      set.push(event)
      widenByEvent(draft, event)
      draft.events[event.Id] = event
    }

    if (addHistory && (set.length > 0 || added.length > 0)) {
      pushHistory(draft, {
        action: added.length > 0 || previous.length === 0 ? 'ADD' : 'UPDATE',
        from: { ...noChange(), events: previous },
        to: { ...noChange(), entities: added, events: set }
      })
    }

    draft.dirty = true
  }))

  useMainStore.getState().updateComputedLinks()
}

export const internalRemoveEvents = (addHistory: boolean, events: IEvent[]) => {
  useMainStore.setState(state => produce(state, draft => {
    const removed = [...new Set(events.map(e => state.events[e.Id]).filter((e): e is IEvent => e != null))]
    for (const event of removed) {
      delete draft.events[event.Id]
    }

    if (addHistory && removed.length > 0) {
      pushHistory(draft, {
        action: 'REMOVE',
        from: { ...noChange(), events: removed },
        to: noChange()
      })
    }

    draft.dirty = true
  }))

  useMainStore.getState().updateComputedLinks()
}

// Takes away the events that a change put there and puts back those it took away
function swapEvents (remove: IEvent[], put: IEvent[]) {
  if (remove.length === 0 && put.length === 0) {
    return
  }

  useMainStore.setState(state => produce(state, draft => {
    for (const event of remove) {
      delete draft.events[event.Id]
    }

    for (const event of put) {
      draft.events[event.Id] = event
      widenByEvent(draft, event)
    }

    draft.dirty = true
  }))

  useMainStore.getState().updateComputedLinks()
}

export function undoChange (change: IChangeHistory) {
  if (change.action === 'GROUP') {
    [...change.changes].reverse().forEach(c => { undoChange(c) })
    return
  }

  switch (change.action) {
    case 'ADD':
      internalRemove(false, change.to.entities, change.to.links, change.to.shapes)
      break
    case 'UPDATE':
      internalUpdate(false, change.from.entities, change.from.links, change.from.shapes, false)
      break
    case 'REMOVE':
      internalAdd(false, change.from.entities, change.from.links, false, change.from.shapes)
      break
  }

  swapEvents(change.to.events, change.from.events)
}

export function redoChange (change: IChangeHistory) {
  if (change.action === 'GROUP') {
    change.changes.forEach(c => { redoChange(c) })
    return
  }

  switch (change.action) {
    case 'ADD':
      internalAdd(false, change.to.entities, change.to.links, false, change.to.shapes)
      break
    case 'UPDATE':
      internalUpdate(false, change.to.entities, change.to.links, change.to.shapes)
      break
    case 'REMOVE':
      internalRemove(false, change.from.entities, change.from.links, change.from.shapes)
      break
  }

  swapEvents(change.from.events, change.to.events)
}

export const internalUpdateLabels = () => {
  useMainStore.setState(state => {
    const stateUpEntities = produce(state.entities, stateDraft => {
      for (const entity of Object.values(state.entities).flat()) {
        const update = produce(entity, draft => {
          updateProps(draft)
        })

        if (hasDifferentLabel(update, entity)) {
          stateDraft[getId(entity)] = replaceVersion(stateDraft[getId(entity)], update)
        }
      }
    })

    const stateUpLinks = produce(state.links, stateDraft => {
      for (const link of Object.values(state.links).flat()) {
        const update = produce(link, draft => {
          updateProps(draft)
        })

        if (hasDifferentLabel(update, link)) {
          stateDraft[getId(link)] = replaceVersion(stateDraft[getId(link)], update)
        }
      }
    })

    const stateUpComputedLinks = state.computedLinks.map(l => {
      return produce(l, draft => {
        updateProps(draft)
      })
    })

    return produce(state, draft => {
      draft.entities = stateUpEntities
      draft.links = stateUpLinks
      draft.computedLinks = stateUpComputedLinks
    })
  })
}
