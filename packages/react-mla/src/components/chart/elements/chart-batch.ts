// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { DataSet } from 'vis-data'

export type Item = { id?: string | number } & Record<string, unknown>
export type Batched = DataSet<Item>
interface Pending { removed: Set<string | number>, updated: Map<string | number, Item> }

// Each entity and link of the chart writes itself to the data of vis-network, and vis-network goes through all of
// the chart after each write. The writes of one render are therefore gathered and made at once when it is done
const pending = new Map<DataSet<Item>, Pending>()

function of (dataset: DataSet<Item>): Pending {
  let p = pending.get(dataset)
  if (p == null) {
    p = { removed: new Set(), updated: new Map() }
    pending.set(dataset, p)
    if (pending.size === 1) {
      queueMicrotask(flush)
    }
  }
  return p
}

export function queueUpdate (dataset: DataSet<Item>, item: Item) {
  of(dataset).updated.set(item.id!, item)
}

export function queueRemove (dataset: DataSet<Item>, id: string | number) {
  const p = of(dataset)
  p.updated.delete(id)
  p.removed.add(id)
}

// What is removed goes first, so that a thing that is removed and made again in the same render is made new
export function flush () {
  const all = [...pending.entries()]
  pending.clear()
  for (const [dataset, p] of all) {
    if (p.removed.size > 0) {
      dataset.remove([...p.removed])
    }
    if (p.updated.size > 0) {
      dataset.update([...p.updated.values()])
    }
  }
}
