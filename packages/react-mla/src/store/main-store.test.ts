// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { beforeAll, describe, expect, test } from 'vitest'
import { DateTime } from 'luxon'
import useMainStore from './main-store'
import { initServices, person } from '../test-utils/setup'
import type { IEvent } from '../interfaces/data-models'
import { getId } from '../utils/utils'
import { inHistoryGroup } from './internal-actions'

beforeAll(async () => {
  // A payment links the accounts it is between, and creates those that are not in the chart
  await initServices(config => {
    (config.Domain as Record<string, unknown>).EventTypes = [{
      TypeId: 'payment',
      Name: 'Payment',
      Source: '',
      Properties: [
        { TypeId: 'payer', Name: 'Payer', FieldType: 'String' },
        { TypeId: 'payee', Name: 'Payee', FieldType: 'String' }
      ],
      Generate: [{
        TypeId: 'LT6',
        Properties: [],
        LinkFrom: [{ TypeId: 'konto', PropertyTypeId: 'payer', EntityPropertyTypeId: 'kontoE1' }],
        LinkTo: [{ TypeId: 'konto', PropertyTypeId: 'payee', EntityPropertyTypeId: 'kontoE1' }]
      }]
    }]
  })
})

describe('versions of an entity', () => {
  test('the version valid at a date is found after a version is replaced', () => {
    const jan = DateTime.fromISO('2020-01-01T00:00:00Z')
    const mar = DateTime.fromISO('2020-03-01T00:00:00Z')
    const id = 'versions-1'

    useMainStore.getState().addEntity(
      person(id, { personE2: 'January' }, { DateFrom: jan }),
      person(id, { personE2: 'March' }, { DateFrom: mar })
    )

    // The March version comes again, for example from a new search
    useMainStore.getState().addEntity(person(id, { personE2: 'March again' }, { DateFrom: mar }))

    const key = getId(person(id))
    const versions = useMainStore.getState().getEntityHistory(key)!
    expect(versions.map(v => v.DateFrom?.toMillis())).toEqual([jan.toMillis(), mar.toMillis()])

    const february = DateTime.fromISO('2020-02-01T00:00:00Z')
    expect(useMainStore.getState().getCurrentEntity(key, february)?.Properties[0].Value).toBe('January')
  })
})

describe('what is added', () => {
  test('is selected when it is new, but not when it was in the chart and got another version', () => {
    useMainStore.getState().addEntity(person('selected-old', { personE2: 'Old' }))
    useMainStore.getState().addEntity(person('selected-old', { personE2: 'Updated' }), person('selected-new', { personE2: 'New' }))
    expect(useMainStore.getState().selectedIds).toEqual([getId(person('selected-new'))])
  })

  test('keeps the selection when nothing is new, as for a new version of the selected entity', () => {
    useMainStore.getState().addEntity(person('selected-versions', { personE2: 'First' }))
    const id = getId(person('selected-versions'))
    useMainStore.getState().addEntity(person('selected-versions', { personE2: 'Second' }, { DateFrom: DateTime.fromISO('2020-06-01T00:00:00Z') }))
    expect(useMainStore.getState().selectedIds).toEqual([id])
  })
})

describe('a shape that is added', () => {
  test('is selected instead of what was selected before', () => {
    useMainStore.getState().addEntity(person('selected-before-shape'))
    useMainStore.getState().addShapes({ Id: 'added-shape', Type: 'rectangle', X: 0, Y: 0, Width: 10, Height: 10 })
    expect(useMainStore.getState().selectedIds).toEqual([])
    expect(useMainStore.getState().selectedShapeIds).toEqual(['added-shape'])
  })

  test('is no longer selected when an entity is added after it', () => {
    useMainStore.getState().addShapes({ Id: 'shape-before-entity', Type: 'rectangle', X: 0, Y: 0, Width: 10, Height: 10 })
    useMainStore.getState().addEntity(person('entity-after-shape'))
    expect(useMainStore.getState().selectedIds).toEqual([getId(person('entity-after-shape'))])
    expect(useMainStore.getState().selectedShapeIds).toEqual([])
  })
})

describe('the version valid at a date', () => {
  test('is a later one when the first has no start, as the first has been valid since before', () => {
    const id = 'versions-undated'
    const june = DateTime.fromISO('2020-06-01T00:00:00Z')
    // The dated version is added first, so the undated one must be sorted before it
    useMainStore.getState().addEntity(person(id, { personE2: 'June' }, { DateFrom: june }))
    useMainStore.getState().addEntity(person(id, { personE2: 'Before' }))
    const key = getId(person(id))
    expect(useMainStore.getState().getCurrentEntity(key, DateTime.fromISO('2020-01-01T00:00:00Z'))?.Properties[0].Value).toBe('Before')
    expect(useMainStore.getState().getCurrentEntity(key, DateTime.fromISO('2020-07-01T00:00:00Z'))?.Properties[0].Value).toBe('June')
  })
})

describe('the date range of the time line', () => {
  test('covers the earliest and the latest of the events that are added together', () => {
    const { minDate, maxDate } = useMainStore.getState()
    const event = (id: string, date: DateTime): IEvent => ({
      Id: id,
      TypeId: 'call',
      Date: date,
      Properties: [],
      LinkFrom: { LT1: { Id: 'a', TypeId: 'person' } },
      LinkTo: { LT1: { Id: 'b', TypeId: 'person' } }
    })

    const earliest = minDate.minus({ years: 2 })
    const early = minDate.minus({ years: 1 })
    const late = maxDate.plus({ years: 1 })
    const latest = maxDate.plus({ years: 2 })

    // The order is not sorted, the earliest and the latest come first
    useMainStore.getState().setEvent(
      event('e1', earliest),
      event('e2', latest),
      event('e3', early),
      event('e4', late)
    )

    expect(useMainStore.getState().minDate.toMillis()).toBe(earliest.toMillis())
    expect(useMainStore.getState().maxDate.toMillis()).toBe(latest.toMillis())
  })
})

describe('undo', () => {
  test('an undone change gives back the source of the entity', () => {
    const id = 'undo-1'
    const key = getId(person(id))
    useMainStore.getState().addEntity(person(id, { personE2: 'Before' }, { SourceSystemId: 'System X' }))

    const added = useMainStore.getState().getEntityHistory(key)![0]
    useMainStore.getState().updateEntity({ ...added, Properties: [{ TypeId: 'personE2', Value: 'After' }] })
    expect(useMainStore.getState().getEntityHistory(key)![0].SourceSystemId).not.toBe('System X')

    useMainStore.getState().undo()
    const restored = useMainStore.getState().getEntityHistory(key)![0]
    expect(restored.Properties[0].Value).toBe('Before')
    expect(restored.SourceSystemId).toBe('System X')

    // Redo makes the change again, and it is shown as modified again
    useMainStore.getState().redo()
    const redone = useMainStore.getState().getEntityHistory(key)![0]
    expect(redone.Properties[0].Value).toBe('After')
    expect(redone.SourceSystemId).not.toBe('System X')
  })
})

describe('undo of events', () => {
  const payment = (id: string, payer: string, payee: string, extra: Partial<IEvent> = {}): IEvent => ({
    Id: id,
    TypeId: 'payment',
    Date: DateTime.fromISO('2021-03-01T12:00:00Z'),
    Properties: [{ TypeId: 'payer', Value: payer }, { TypeId: 'payee', Value: payee }],
    LinkFrom: {},
    LinkTo: {},
    ...extra
  })

  const accounts = (number: string) => Object.values(useMainStore.getState().entities).flat()
    .filter(e => e.TypeId === 'konto' && e.Properties.some(p => p.TypeId === 'kontoE1' && p.Value === number))

  test('takes away the events that were added and the entities they created, and redo puts them back', () => {
    useMainStore.getState().setEvent(payment('undo-ev-1', '111-1', '222-2'), payment('undo-ev-2', '111-1', '333-3'))
    expect(accounts('111-1')).toHaveLength(1)
    expect(useMainStore.getState().computedLinks.length).toBeGreaterThan(0)

    useMainStore.getState().undo()
    expect(useMainStore.getState().events['undo-ev-1']).toBeUndefined()
    expect(useMainStore.getState().events['undo-ev-2']).toBeUndefined()
    expect(accounts('111-1')).toHaveLength(0)
    expect(accounts('333-3')).toHaveLength(0)
    expect(useMainStore.getState().computedLinks.some(l => l.Events.some(e => e.Id === 'undo-ev-1'))).toBe(false)

    useMainStore.getState().redo()
    expect(useMainStore.getState().events['undo-ev-1']).toBeDefined()
    expect(accounts('111-1')).toHaveLength(1)
    expect(accounts('333-3')).toHaveLength(1)
    expect(useMainStore.getState().computedLinks.some(l => l.Events.some(e => e.Id === 'undo-ev-2'))).toBe(true)
  })

  test('gives back the event that was replaced', () => {
    const linked = { LinkFrom: { LT1: { Id: 'a', TypeId: 'person' } }, LinkTo: { LT1: { Id: 'b', TypeId: 'person' } } }
    useMainStore.getState().setEvent(payment('undo-ev-replace', 'x', 'y', { ...linked, Properties: [{ TypeId: 'payer', Value: 'Before' }] }))
    useMainStore.getState().setEvent(payment('undo-ev-replace', 'x', 'y', { ...linked, Properties: [{ TypeId: 'payer', Value: 'After' }] }))

    useMainStore.getState().undo()
    expect(useMainStore.getState().events['undo-ev-replace'].Properties[0].Value).toBe('Before')

    useMainStore.getState().redo()
    expect(useMainStore.getState().events['undo-ev-replace'].Properties[0].Value).toBe('After')
  })

  test('gives back the events that were removed', () => {
    useMainStore.getState().setEvent(payment('undo-ev-removed', '444-4', '555-5'))
    const event = useMainStore.getState().events['undo-ev-removed']

    useMainStore.getState().removeEvent(event)
    expect(useMainStore.getState().events['undo-ev-removed']).toBeUndefined()

    useMainStore.getState().undo()
    expect(useMainStore.getState().events['undo-ev-removed']).toEqual(event)

    useMainStore.getState().redo()
    expect(useMainStore.getState().events['undo-ev-removed']).toBeUndefined()
  })

  test('takes away the entities and events that were added together in one step', () => {
    inHistoryGroup(() => {
      useMainStore.getState().addEntity(person('undo-group'))
      useMainStore.getState().setEvent(payment('undo-ev-group', '666-6', '777-7'))
    })
    const key = getId(person('undo-group'))

    useMainStore.getState().undo()
    expect(useMainStore.getState().entities[key]).toBeUndefined()
    expect(useMainStore.getState().events['undo-ev-group']).toBeUndefined()
    expect(accounts('666-6')).toHaveLength(0)

    useMainStore.getState().redo()
    expect(useMainStore.getState().entities[key]).toBeDefined()
    expect(useMainStore.getState().events['undo-ev-group']).toBeDefined()
    expect(accounts('666-6')).toHaveLength(1)
  })

  test('is not possible for the events of a project that is opened', () => {
    const before = useMainStore.getState().history.length
    const position = useMainStore.getState().historyPosition
    useMainStore.getState().open(JSON.stringify({
      Entities: [],
      Links: [],
      Events: [payment('undo-ev-open', '888-8', '999-9')],
      context: ''
    }))

    expect(useMainStore.getState().events['undo-ev-open']).toBeDefined()
    expect(useMainStore.getState().history.length).toBe(before)
    expect(useMainStore.getState().historyPosition).toBe(position)
  })
})
