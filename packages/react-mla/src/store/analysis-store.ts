// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { create } from 'zustand'
import configService from '../services/configurationService'
import useMainStore from './main-store'

export type AnalysisView = 'timeline' | 'phase'
export type LineText = 'title' | 'role' | 'none'

export interface AnalysisGroup {
  Id: string
  Name: string
  EntityTypeIds: string[]
}

export interface AnalysisSetup {
  // '' when the user has changed it
  Preset: string
  EntityTypeId: string
  LinkTypeId?: string
  LinkPropertyId?: string
  Groups: AnalysisGroup[]
  NoteRows: string[]
  PhaseLabel?: string
  EmptyPhaseText?: string
}

export interface AnalysisSource {
  EntityTypeId: string
  LinkTypeId?: string
  LinkPropertyId?: string
}

// yyyy-MM-dd. Without them a view covers all its activities
export interface Period {
  From?: string
  To?: string
}

export interface TimelineSettings extends Period {
  Title: string
  Source?: AnalysisSource
  ShowPhases: boolean
  ShowDate: boolean
  ShowTicks: boolean
  ShowArrows: boolean
  LineText: LineText
  DayWidth: number
  LongLabel: boolean
}

export interface PhaseSettings extends Period {
  Title: string
  DateDiff: boolean
  ShowRoles: boolean
  ShowEmpty: boolean
  PhaseWidth: number
  LongLabel: boolean
}

// Every part is optional, so that older files and partial ones can be read
export interface AnalysisFile {
  Setup?: Partial<AnalysisSetup>
  Timeline?: { Chosen?: string[] | null, Excluded?: string[], Settings?: Partial<TimelineSettings> }
  Phase?: { Chosen?: string[] | null, Settings?: Partial<PhaseSettings> }
  // By the id of the phase and the name of the row
  Notes?: Record<string, Record<string, string>>
}

const DEFAULT_TIMELINE: TimelineSettings = {
  Title: '',
  ShowPhases: true,
  ShowDate: true,
  ShowTicks: true,
  ShowArrows: true,
  LineText: 'title',
  DayWidth: 170,
  LongLabel: false
}

const DEFAULT_PHASE: PhaseSettings = {
  Title: '',
  DateDiff: false,
  ShowRoles: true,
  ShowEmpty: true,
  PhaseWidth: 300,
  LongLabel: false
}

const PANEL_KEYS = { selection: 'mla.analysis.selectionOpen', settings: (view: AnalysisView) => 'mla.analysis.settingsOpen.' + view }

// Kept in localStorage, not in the project file
export function readPanel (key: string, open: boolean): boolean {
  try {
    const stored = window.localStorage.getItem(key)
    return stored == null ? open : stored === 'true'
  } catch {
    return open
  }
}

function writePanel (key: string, open: boolean) {
  try {
    window.localStorage.setItem(key, String(open))
  } catch {
    // Only kept until the page is closed
  }
}

// Only a day written as yyyy-MM-dd is kept
function period (settings?: Partial<Period>): Period {
  const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined)
  return { From: day(settings?.From), To: day(settings?.To) }
}

// Without presets, one group per type of entity
export function presetSetup (presetName?: string): AnalysisSetup {
  const config = configService.getConfiguration()
  const phase = config.TimeAnalysis?.PhaseAnalysis
  const entityTypes = config.Domain.EntityTypes
  const activityTypeId = phase?.EntityTypeId ?? entityTypes[0]?.TypeId ?? ''
  const preset = phase?.Presets?.find(p => p.Name === presetName) ?? (presetName == null ? phase?.Presets?.[0] : undefined)

  const groups = preset?.Groups != null
    ? preset.Groups.map((g, i) => ({ Id: 'g' + (i + 1), Name: g.Name, EntityTypeIds: [...g.EntityTypeIds] }))
    : entityTypes.filter(t => t.TypeId !== activityTypeId && t.Internal !== true).map((t, i) => ({ Id: 'g' + (i + 1), Name: t.Name ?? t.TypeId, EntityTypeIds: [t.TypeId] }))

  return {
    Preset: preset?.Name ?? '',
    EntityTypeId: activityTypeId,
    LinkTypeId: phase?.LinkTypeId,
    LinkPropertyId: phase?.LinkPropertyId,
    Groups: groups,
    NoteRows: [...(preset?.NoteRows ?? [])],
    PhaseLabel: preset?.Labels?.Phase,
    EmptyPhaseText: preset?.Labels?.EmptyPhase
  }
}

interface AnalysisState {
  view?: AnalysisView
  setup?: AnalysisSetup
  // null until the user chooses, and then all that take part are shown
  timelineChosen: string[] | null
  phaseChosen: string[] | null
  excluded: string[]
  notes: Record<string, Record<string, string>>
  timeline: TimelineSettings
  phase: PhaseSettings
  selectionOpen: boolean
  settingsOpen: Record<AnalysisView, boolean>

  open: (view: AnalysisView) => void
  close: () => void
  getSetup: () => AnalysisSetup
  getTimelineSource: () => AnalysisSource
  changeSetup: (patch: Partial<AnalysisSetup>) => void
  applyPreset: (name: string) => void
  setChosen: (view: AnalysisView, keys: string[]) => void
  setExcluded: (keys: string[]) => void
  setNote: (phaseId: string, row: string, text: string) => void
  setTimeline: (patch: Partial<TimelineSettings>) => void
  setPhase: (patch: Partial<PhaseSettings>) => void
  setSelectionOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  serialize: () => AnalysisFile | undefined
  load: (file?: AnalysisFile) => void
}

const markDirty = () => { useMainStore.getState().setDirty(true) }

const useAnalysisStore = create<AnalysisState>((set, get) => ({
  view: undefined,
  setup: undefined,
  timelineChosen: null,
  phaseChosen: null,
  excluded: [],
  notes: {},
  timeline: { ...DEFAULT_TIMELINE },
  phase: { ...DEFAULT_PHASE },
  selectionOpen: readPanel(PANEL_KEYS.selection, true),
  settingsOpen: { timeline: readPanel(PANEL_KEYS.settings('timeline'), false), phase: readPanel(PANEL_KEYS.settings('phase'), false) },

  open: (view) => { set({ view }) },
  close: () => { set({ view: undefined }) },
  getSetup: () => get().setup ?? presetSetup(),
  getTimelineSource: () => {
    const source = get().timeline.Source
    if (source != null) {
      return source
    }
    const { EntityTypeId, LinkTypeId, LinkPropertyId } = presetSetup()
    return { EntityTypeId, LinkTypeId, LinkPropertyId }
  },
  changeSetup: (patch) => {
    set({ setup: { ...get().getSetup(), ...patch, Preset: '' } })
    markDirty()
  },
  applyPreset: (name) => {
    set({ setup: presetSetup(name) })
    markDirty()
  },
  setChosen: (view, keys) => {
    set(view === 'timeline' ? { timelineChosen: keys } : { phaseChosen: keys })
    markDirty()
  },
  setExcluded: (keys) => {
    set({ excluded: keys })
    markDirty()
  },
  setNote: (phaseId, row, text) => {
    const notes = get().notes
    set({ notes: { ...notes, [phaseId]: { ...notes[phaseId], [row]: text } } })
    markDirty()
  },
  setTimeline: (patch) => {
    set({ timeline: { ...get().timeline, ...patch } })
    markDirty()
  },
  setPhase: (patch) => {
    set({ phase: { ...get().phase, ...patch } })
    markDirty()
  },
  setSelectionOpen: (open) => {
    writePanel(PANEL_KEYS.selection, open)
    set({ selectionOpen: open })
  },
  setSettingsOpen: (open) => {
    const view = get().view
    if (view == null) return
    writePanel(PANEL_KEYS.settings(view), open)
    set({ settingsOpen: { ...get().settingsOpen, [view]: open } })
  },

  // Nothing is written when the views have not been used, so that such a file is unchanged
  serialize: () => {
    const s = get()
    const untouched = s.setup == null && s.timelineChosen == null && s.phaseChosen == null && s.excluded.length === 0 &&
      Object.keys(s.notes).length === 0 &&
      JSON.stringify(s.timeline) === JSON.stringify(DEFAULT_TIMELINE) && JSON.stringify(s.phase) === JSON.stringify(DEFAULT_PHASE)
    if (untouched) {
      return undefined
    }

    return {
      Setup: s.setup,
      Timeline: { Chosen: s.timelineChosen, Excluded: s.excluded, Settings: s.timeline },
      Phase: { Chosen: s.phaseChosen, Settings: s.phase },
      Notes: s.notes
    }
  },

  // Older files, and missing or wrong parts, get the defaults
  load: (file) => {
    const list = (value: unknown): string[] | null => (Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : null)
    const setup = file?.Setup != null && typeof file.Setup === 'object' && typeof file.Setup.EntityTypeId === 'string'
      ? { ...presetSetup(), ...file.Setup, Groups: Array.isArray(file.Setup.Groups) ? file.Setup.Groups : presetSetup().Groups, NoteRows: list(file.Setup.NoteRows) ?? [] }
      : undefined
    const notes = file?.Notes != null && typeof file.Notes === 'object' ? file.Notes : {}

    set({
      setup,
      timelineChosen: list(file?.Timeline?.Chosen),
      phaseChosen: list(file?.Phase?.Chosen),
      excluded: list(file?.Timeline?.Excluded) ?? [],
      notes,
      timeline: {
        ...DEFAULT_TIMELINE,
        ...(file?.Timeline?.Settings ?? {}),
        Source: typeof file?.Timeline?.Settings?.Source?.EntityTypeId === 'string' ? file.Timeline.Settings.Source : undefined,
        ...period(file?.Timeline?.Settings)
      },
      phase: { ...DEFAULT_PHASE, ...(file?.Phase?.Settings ?? {}), ...period(file?.Phase?.Settings) }
    })
  }
}))

export default useAnalysisStore
