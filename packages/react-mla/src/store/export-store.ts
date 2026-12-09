// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { create } from 'zustand'
import { DateTime } from 'luxon'
import type { IExportTemplate } from '../interfaces/configuration'
import configService from '../services/configurationService'
import useAppStore from './app-store'
import useMainStore from './main-store'
import { type EntityOf, type ExportGroup, exportFile, templatesFor, zipName } from '../utils/export/build'
import { writeZip } from '../utils/export/zip'
import { download } from '../utils/import/download'
import { loadOwnExportTemplates, storeOwnExportTemplates } from '../utils/export/own-templates'

// What is chosen for a type: all of its data, or a template by its id
export const ALL = '#all'
// What a type left out was chosen as before, when it was saved so
const NONE = '#none'

// The choice of each type, and the types that are left out, are kept in the browser, so that a type is written the same way
// the next time. A type left out keeps its choice for when it is taken in again
const CHOICES = 'mla.export.choices'
const LEFT = 'mla.export.left'

function load<T> (key: string, fallback: T, valid: (value: unknown) => boolean): T {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown
    return valid(saved) ? saved as T : fallback
  } catch {
    return fallback
  }
}

function keep (key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The choice is kept for this visit when the browser does not keep it
  }
}

function loadChoices (): { choices: Record<string, string>, left: string[] } {
  const saved = load<Record<string, string>>(CHOICES, {}, x => typeof x === 'object' && x != null && !Array.isArray(x))
  const left = load<string[]>(LEFT, [], x => Array.isArray(x))
  const choices = Object.fromEntries(Object.entries(saved).filter(([, x]) => x !== NONE))
  return { choices, left: [...new Set([...left, ...Object.keys(saved).filter(x => saved[x] === NONE)])] }
}

// What the last export wrote, to tell the user
export interface ExportDone {
  name: string
  files: Array<{ name: string, typeId: string, kind: ExportGroup['kind'], count: number }>
}

interface ExportState {
  // The templates made in this browser, after those of the configuration
  own: IExportTemplate[]
  choices: Record<string, string>
  // The types that are not written
  left: string[]
  done: ExportDone | undefined

  open: () => void
  choose: (typeId: string, choice: string) => void
  include: (typeId: string, included: boolean) => void
  run: (groups: ExportGroup[]) => void
  again: () => void
  // Keeps a template made in this browser, and chooses it for its type
  saveTemplate: (template: IExportTemplate) => void
  removeTemplate: (id: string) => void
}

// The templates the user can choose from
export function exportTemplates (own = useExportStore.getState().own): IExportTemplate[] {
  return [...configService.getExportTemplates(), ...own]
}

// The type a template is for
export function templateType (template: IExportTemplate): string {
  return template.Entity?.TypeId ?? template.Link?.TypeId ?? ''
}

// What is chosen for a type, and whether it is written. A template that is gone gives all of its data
export function choiceOf (group: ExportGroup, state: Pick<ExportState, 'choices' | 'left'> = useExportStore.getState()): { choice: string, template?: IExportTemplate, included: boolean } {
  const included = !state.left.includes(group.typeId)
  const choice = state.choices[group.typeId] ?? ALL
  const template = choice === ALL ? undefined : templatesFor(exportTemplates(), group).find(x => x.Id === choice)
  return template != null ? { choice, template, included } : { choice: ALL, included }
}

// The entity at an end of a relation as it is in the chart, or only its id and type when it is not
export const entityOf: EntityOf = (id, typeId) => useMainStore.getState().getCurrentEntity(id + typeId) ?? { Id: id, TypeId: typeId, Properties: [] }

const useExportStore = create<ExportState>((set, get) => ({
  own: loadOwnExportTemplates(),
  ...loadChoices(),
  done: undefined,

  open: () => {
    set(() => ({ done: undefined }))
    useAppStore.getState().setTool('export')
  },
  choose: (typeId, choice) => {
    const choices = { ...get().choices, [typeId]: choice }
    keep(CHOICES, choices)
    set(() => ({ choices }))
  },
  include: (typeId, included) => {
    const left = included ? get().left.filter(x => x !== typeId) : [...new Set([...get().left, typeId])]
    keep(LEFT, left)
    set(() => ({ left }))
  },
  // One type gives a csv file, more than one a zip with a file for each, as browsers stop many downloads in a row
  run: (groups) => {
    const files = groups.flatMap(group => {
      const { included, template } = choiceOf(group, get())
      return !included ? [] : [{ ...exportFile(group, template, entityOf), kind: group.kind }]
    })
    if (files.length === 0) {
      return
    }

    const now = DateTime.now()
    const name = files.length === 1 ? files[0].name : zipName(now)
    if (files.length === 1) {
      download(name, files[0].bytes, 'text/csv')
    } else {
      download(name, writeZip(files, now), 'application/zip')
    }
    set(() => ({ done: { name, files: files.map(x => ({ name: x.name, typeId: x.typeId, kind: x.kind, count: x.count })) } }))
  },
  again: () => {
    set(() => ({ done: undefined }))
  },
  saveTemplate: (template) => {
    const current = get().own
    // A changed template keeps its place in the list
    const own = current.some(x => x.Id === template.Id) ? current.map(x => x.Id === template.Id ? template : x) : [...current, template]
    storeOwnExportTemplates(own)
    set(() => ({ own }))
    get().choose(templateType(template), template.Id)
  },
  // A type that had the template gets all of its data again
  removeTemplate: (id) => {
    const own = get().own.filter(x => x.Id !== id)
    storeOwnExportTemplates(own)
    const choices = Object.fromEntries(Object.entries(get().choices).filter(([, choice]) => choice !== id))
    keep(CHOICES, choices)
    set(() => ({ own, choices }))
  }
}))

// What was written is told until the selection changes, as the panel then is about other things
useMainStore.subscribe((state, before) => {
  if (state.selectedIds !== before.selectedIds && useExportStore.getState().done != null) {
    useExportStore.getState().again()
  }
})

export default useExportStore
