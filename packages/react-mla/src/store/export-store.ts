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

// What is chosen for a type: all of its data, a template by its id, or to leave the type out
export const ALL = '#all'
export const NONE = '#none'

// The choice of each type is kept in the browser, so that a type gets the same template the next time
const CHOICES = 'mla.export.choices'

function loadChoices (): Record<string, string> {
  try {
    const saved = JSON.parse(localStorage.getItem(CHOICES) ?? '{}') as unknown
    return typeof saved === 'object' && saved != null && !Array.isArray(saved) ? saved as Record<string, string> : {}
  } catch {
    return {}
  }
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
  done: ExportDone | undefined

  open: () => void
  choose: (typeId: string, choice: string) => void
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

// What is chosen for a type. A template that is gone gives all of its data
export function choiceOf (group: ExportGroup, choices = useExportStore.getState().choices): { choice: string, template?: IExportTemplate } {
  const choice = choices[group.typeId] ?? ALL
  if (choice === ALL || choice === NONE) {
    return { choice }
  }
  const template = templatesFor(exportTemplates(), group).find(x => x.Id === choice)
  return template != null ? { choice, template } : { choice: ALL }
}

// The entity at an end of a relation as it is in the chart, or only its id and type when it is not
export const entityOf: EntityOf = (id, typeId) => useMainStore.getState().getCurrentEntity(id + typeId) ?? { Id: id, TypeId: typeId, Properties: [] }

function storeChoices (choices: Record<string, string>) {
  try {
    localStorage.setItem(CHOICES, JSON.stringify(choices))
  } catch {
    // The choice is kept for this visit when the browser does not keep it
  }
}

const useExportStore = create<ExportState>((set, get) => ({
  own: loadOwnExportTemplates(),
  choices: loadChoices(),
  done: undefined,

  open: () => {
    set(() => ({ done: undefined }))
    useAppStore.getState().setTool('export')
  },
  choose: (typeId, choice) => {
    const choices = { ...get().choices, [typeId]: choice }
    storeChoices(choices)
    set(() => ({ choices }))
  },
  // One type gives a csv file, more than one a zip with a file for each, as browsers stop many downloads in a row
  run: (groups) => {
    const files = groups.flatMap(group => {
      const { choice, template } = choiceOf(group, get().choices)
      return choice === NONE ? [] : [{ ...exportFile(group, template, entityOf), kind: group.kind }]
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
    storeChoices(choices)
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
