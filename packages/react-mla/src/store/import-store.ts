// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { create } from 'zustand'
import type { IImportTemplate } from '../interfaces/configuration'
import configService from '../services/configurationService'
import useMainStore from './main-store'
import useAppStore from './app-store'
import { inHistoryGroup, internalAdd } from './internal-actions'
import { type ImportFile, type ReadResult, readCsvFile } from '../utils/import/read'
import { loadOwnTemplates, storeOwnTemplates } from '../utils/import/own-templates'
import type { ImportSummary } from '../utils/import/summary'
import { getId } from '../utils/utils'

export interface ImportedFile {
  name: string
  size: number
  text: string
  parsed: ImportFile
}

// What the last import added, to tell the user and to select it
export interface ImportDone {
  file: string
  summary: ImportSummary
  skipped: number
  ids: string[]
}

interface ImportState {
  // The templates made in this browser, after those of the configuration
  own: IImportTemplate[]
  template: IImportTemplate | undefined
  file: ImportedFile | undefined
  answers: Record<string, string>
  adding: boolean
  done: ImportDone | undefined

  open: () => void
  chooseTemplate: (template: IImportTemplate | undefined) => void
  setFile: (name: string, size: number, text: string) => void
  clearFile: () => void
  answer: (key: string, value: string) => void
  add: (result: ReadResult, summary: ImportSummary) => Promise<void>
  // Another file with the same template, the answers are asked again as they are about the file
  again: () => void
  // Keeps a template made in this browser and chooses it, with the file that was chosen read again with it
  saveTemplate: (template: IImportTemplate) => void
  removeTemplate: (id: string) => void
}

const empty = { file: undefined, answers: {}, adding: false, done: undefined }

// The templates the user can choose from
export function importTemplates (own = useImportStore.getState().own): IImportTemplate[] {
  return [...configService.getImportTemplates(), ...own]
}

const useImportStore = create<ImportState>((set, get) => ({
  own: loadOwnTemplates(),
  template: undefined,
  ...empty,

  // A template is chosen when there is only one
  open: () => {
    const templates = importTemplates()
    set(() => ({ ...empty, template: templates.length === 1 ? templates[0] : get().template }))
    useAppStore.getState().setTool('import')
  },
  chooseTemplate: (template) => {
    const file = get().file
    set(() => ({
      template,
      answers: {},
      done: undefined,
      // The file is read again with the format of the new template
      file: file != null && template != null ? { ...file, parsed: readCsvFile(file.text, template) } : file
    }))
  },
  setFile: (name, size, text) => {
    const template = get().template
    if (template == null) {
      return
    }
    set(() => ({ file: { name, size, text, parsed: readCsvFile(text, template) }, answers: {}, done: undefined }))
  },
  clearFile: () => {
    set(() => ({ file: undefined, answers: {}, done: undefined }))
  },
  answer: (key, value) => {
    set(state => ({ answers: { ...state.answers, [key]: value } }))
  },
  add: async (result, summary) => {
    set(() => ({ adding: true }))
    // The text that it is being added is shown before the work starts, as the page does nothing else meanwhile
    await new Promise(resolve => { requestAnimationFrame(() => { setTimeout(resolve, 0) }) })

    try {
      inHistoryGroup(() => {
        if (result.entities.length > 0 || result.links.length > 0) {
          internalAdd(true, result.entities, result.links, false)
        }
        if (result.events.length > 0) {
          useMainStore.getState().setEvent(...result.events)
        }
      })

      // What the events were linked to, as the events themselves are not in the chart as things
      const events = useMainStore.getState().events
      const linked = result.events.flatMap(e => {
        const added = events[e.Id]
        return added == null ? [] : [...Object.values(added.LinkFrom), ...Object.values(added.LinkTo)].map(x => x.Id + x.TypeId)
      })
      const ids = [...new Set([...result.entities.map(e => getId(e)), ...result.links.map(l => getId(l)), ...linked])]

      set(state => ({
        adding: false,
        done: { file: state.file?.name ?? '', summary, skipped: result.skipped.length, ids }
      }))
    } catch (e) {
      set(() => ({ adding: false }))
      throw e
    }
  },
  again: () => {
    set(() => ({ ...empty }))
  },
  saveTemplate: (template) => {
    const current = get().own
    const at = current.findIndex(x => x.Id === template.Id)
    // A changed template keeps its place in the list
    const own = at < 0 ? [...current, template] : current.map(x => x.Id === template.Id ? template : x)
    storeOwnTemplates(own)
    const file = get().file
    set(() => ({ own, ...empty, template, file: file != null ? { ...file, parsed: readCsvFile(file.text, template) } : undefined }))
  },
  removeTemplate: (id) => {
    const own = get().own.filter(x => x.Id !== id)
    storeOwnTemplates(own)
    set(state => state.template?.Id === id ? { own, ...empty, template: undefined } : { own })
  }
}))

// Closing the tool panel starts the import over the next time
useAppStore.subscribe((state, previous) => {
  if (state.selectedTool !== 'import' && previous.selectedTool === 'import') {
    useImportStore.setState(() => ({ ...empty }))
  }
})

export default useImportStore
