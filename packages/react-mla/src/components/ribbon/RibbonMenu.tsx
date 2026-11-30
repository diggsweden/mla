// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type ReactNode, useMemo } from 'react'

import ArchiveMenu from './ArchiveMenu'
import UndoRedo from './UndoRedo'
import AnalysisTabPanel from './tab/AnalysisTabPanel'
import LayoutTabPanel from './tab/LayoutTabPanel'
import MapTabPanel from './tab/MapTabPanel'
import ToolsTabPanel from './tab/ToolsTabPanel'
import StartTabPanel from './tab/StartTabPanel'
import StyleTabPanel from './tab/StyleTabPanel'
import SearchTabPanel from './tab/SearchTabPanel'
import DrawTabPanel from './tab/DrawTabPanel'

import configService from '../../services/configurationService'
import useAppStore, { type Tab } from '../../store/app-store'
import useAnalysisStore from '../../store/analysis-store'
import { useTranslation } from 'react-i18next'

const ALL_TABS = ['start', 'search find', 'analysis', 'draw', 'look feel', 'select', 'show', 'map'] as Tab[]

interface Props {
  // Shown first on the row of the tabs, like the name of the app
  title?: ReactNode
}

function RibbonMenu (props: Props) {
  const { t } = useTranslation();
  const configuration = configService.getConfiguration()

  const activeTab = useAppStore((state) => state.selectedTab)
  const setActiveTab = useAppStore((state) => state.setTab)
  const setActiveTool = useAppStore((state) => state.setTool)
  const setShapeTool = useAppStore((state) => state.setShapeTool)

  function showTab (tab: Tab) {
    // Another tab than Analysis shows the chart again
    if (tab !== 'analysis') {
      useAnalysisStore.getState().close()
    }
    setActiveTool(undefined)
    setShapeTool(undefined)
    useAppStore.getState().setLinkTool(false)
    setActiveTab(tab)
  }

  function getTab (tab: Tab) {
    switch (tab) {
      case 'start':
        return <StartTabPanel />
      case 'search find':
        return <SearchTabPanel />
      case 'analysis':
        return <AnalysisTabPanel />
      case 'draw':
        return <DrawTabPanel />
      case 'look feel':
        return <StyleTabPanel />
      case 'show':
        return <LayoutTabPanel />
      case 'select':
        return <ToolsTabPanel />
      case 'map':
        return <MapTabPanel />
      default:
        return null
    }
  }

  const [searchToolsAvailable, exploreToolsAvailable] = useMemo(() => {
    return [
      (configService.getSearchServices().filter(s => s.Parameters.Form != null)?.length ?? 0) > 0,
      (configService.getSearchServices().filter(s => s.Parameters.EntityTypes != null)?.length ?? 0) > 0
    ]
  }, [])

  const tabs = useMemo(() => {
    let tabs = ALL_TABS;
    if (configuration.Menu?.Draw?.Show === false) {
      tabs = tabs.filter(t => t !== 'draw')
    }

    if (configuration.MapConfiguration == null) {
      tabs = tabs.filter(t => t !== 'map')
    }

    if (!searchToolsAvailable && !exploreToolsAvailable) {
      tabs = tabs.filter(t => t !== 'search find')
    }

    return tabs
  }, [configuration.Menu?.Draw?.Show, configuration.MapConfiguration, searchToolsAvailable, exploreToolsAvailable])

  // Left and right between the tabs, as for tabs everywhere
  function onTabKey (e: React.KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') {
      return
    }
    e.preventDefault()
    const index = tabs.indexOf(activeTab) + (e.key === 'ArrowRight' ? 1 : -1)
    const next = tabs[(index + tabs.length) % tabs.length]
    showTab(next)
    window.setTimeout(() => {
      (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    })
  }

  return <div className="m:flex m:flex-col m:select-none">
    {/* The title and the tabs on one row, with their text on the middle of it. The chosen tab has the grey of the panel and goes into it */}
    <div className="m:w-full m:h-11 m:flex m:items-center m:leading-6">
      {props.title}
      {/* Arkiv, undo and redo come before the tabs, and a line keeps them apart */}
      <div className="m:flex m:items-center m:gap-1">
        {configuration.Menu?.Archive?.Show !== false && <ArchiveMenu />}
        {configuration.Menu?.Start?.Undo !== false && <UndoRedo />}
        <span aria-hidden="true" className="m:w-px m:h-5 m:bg-white/30 m:mx-2 m:self-center" />
      </div>
      <ul role="tablist" onKeyDown={onTabKey} className="m:flex m:items-stretch m:self-stretch m:min-w-0 m:overflow-x-auto">
        {tabs.map(tab =>
          <li key={tab} role="presentation" className="m:flex">
            <button type="button" role="tab" aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1} onClick={() => { showTab(tab) }}
              // The shape of a tab is drawn behind its text, so that every tab keeps its text on the same line and the same width.
              // The chosen one has the grey of the panel, and the one under the pointer a lighter blue
              className={'m:relative m:flex m:items-center m:px-3 m:text-[14px] m:font-medium m:whitespace-nowrap m:cursor-pointer m:outline-none ' +
                'm:before:absolute m:before:inset-x-0 m:before:top-1.5 m:before:bottom-0 m:before:rounded-t-md m:before:content-[\'\'] ' +
                'm:focus-visible:outline-2 m:focus-visible:outline-white m:focus-visible:outline-offset-[-4px] m:focus-visible:rounded-t-md ' +
                (activeTab === tab
                  ? 'm:text-primary m:before:bg-gray-100'
                  : 'm:text-[#dbe6f3] m:hover:text-white m:hover:before:bg-white/10')}>
              <span className="m:relative">{t(tab)}</span>
            </button>
          </li>
        )}
      </ul>
    </div>
    <div className="m:w-full m:flex m:flex-row">
      <div className="m:w-full m:bg-gray-100 m:text-black">
        {getTab(activeTab)}
      </div>
    </div>
  </div>
}

export default RibbonMenu
