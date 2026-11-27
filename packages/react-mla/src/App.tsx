// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useMemo } from 'react'

import Chart from './components/chart/Chart'
import RibbonMenu from './components/ribbon/RibbonMenu'
import PropertiesPanel from './components/properties/PropertiesPanel'
import ToolPanel from './components/tools/ToolPanel'
import Timeline from './components/timeline/Timeline'
import useMainStore from './store/main-store'
import configService from './services/configurationService'
import useAppStore from './store/app-store'
import { getContextValue } from './utils/context'
import ErrorBoundary from './components/common/ErrorBoundary'
import AppShortcuts from './components/common/AppShortcuts'
import Footer from './components/common/Footer'
import MapView from './components/map/Map'
import AnalysisView from './components/analysis/AnalysisView'
import i18n from "i18next";

import 'vis-network/styles/vis-network.min.css'
import './App.css'

export default function App () {
  const history = useAppStore((state) => state.historyMode)
  const map = useAppStore((state) => state.showMap)
  const context = useMainStore((state) => state.context)
  const title = useMemo(() => getContextValue(context, 'title') ?? i18n.t('name'), [context])

  return (
    <AppShortcuts className="m:h-full m:w-full m:max-h-full m:max-w-full m:text-base m:flex m:flex-col">
        <header className="m:flex-none m:w-full m:border-b m:border-gray-300 m:text-white m:bg-primary">
          <RibbonMenu title={<h1 className="m:flex-none m:whitespace-nowrap m:pl-4 m:pr-3 m:text-[15px] m:font-bold m:tracking-wide" title={'MLA - ' + title}>MLA</h1>} />
        </header>
        <section className="m:flex-1 m:flex m:min-h-0 m:relative">
          <Chart className="m:h-full m:flex-1 m:relative m:overflow-hidden">
            <div className="m:h-full m:w-full m:flex m:flex-row m:overflow-hidden">
              <ToolPanel className="m:w-[320px] m:flex-none m:h-full m:border-r m:border-gray-300 m:pointer-events-auto" />
              <div className="m:flex-1 m:flex m:pointer-events-none">
                {history && <div className="m:w-full m:self-end m:mb-5">
                  <Timeline className="m:pointer-events-auto" />
                </div>}
              </div>
              <PropertiesPanel className="m:w-[340px] m:flex-none m:h-full m:border-l m:border-gray-300 m:pointer-events-auto" />
            </div>
          </Chart>

          {configService.getConfiguration().MapConfiguration && (<ErrorBoundary>
            <div className={(map ? '' : 'm:hidden ') + 'm:h-full m:w-1 m:bg-gray-300 m:z-10 m:hover:cursor-col-resize'} />
            <MapView className={(map ? '' : 'm:hidden ') + 'm:h-full m:w-full m:flex-1'} />
          </ErrorBoundary>)}

          {/* The analysis views cover the chart, which keeps its state underneath */}
          <ErrorBoundary>
            <AnalysisView className="m:absolute m:inset-0 m:z-20" />
          </ErrorBoundary>
        </section>
        
          <Footer />
    </AppShortcuts>
  )
}
