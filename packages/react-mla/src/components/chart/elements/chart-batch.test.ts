// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { describe, expect, test, vi } from 'vitest'
import { DataSet } from 'vis-data'
import { type Item, queueRemove, queueUpdate } from './chart-batch'

describe('the writes to the chart', () => {
  test('are made at once when the render is done, with what is removed first', async () => {
    const dataset = new DataSet<Item>([{ id: 'a', label: 'old' }, { id: 'b' }])
    const changes: string[] = []
    dataset.on('*', (event) => { changes.push(event) })

    queueUpdate(dataset, { id: 'c' })
    queueUpdate(dataset, { id: 'd' })
    queueRemove(dataset, 'a')
    queueUpdate(dataset, { id: 'a', label: 'new' })
    queueUpdate(dataset, { id: 'b', label: 'gone' })
    queueRemove(dataset, 'b')
    expect(changes).toEqual([])

    await vi.waitFor(() => { expect(changes).toEqual(['remove', 'add']) })
    expect(dataset.get().map(i => [i.id, i.label])).toEqual([['c', undefined], ['d', undefined], ['a', 'new']])
  })
})
