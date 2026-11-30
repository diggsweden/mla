// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import ChartEntity from './ChartNode'
import ChartEdge from './ChartEdge'
import type { ILink } from '../../../interfaces/data-models'
import { memo, useMemo } from 'react'
import useMainStore from '../../../store/main-store'
import { countLinks, linkPair } from '../../../utils/vis-data-utils'

function ContentRenderer () {
  const date = useMainStore(state => state.currentDate)

  const entities = useMainStore((state) => state.entities)
  const links = useMainStore((state) => state.links)
  const computedLinks = useMainStore((state) => state.computedLinks)
  const data = useMainStore((state) => state.data)

  const getEntity = useMainStore(state => state.getCurrentEntity)
  const getLink = useMainStore(state => state.getCurrentLink)

  const counts = useMemo(() => countLinks([...Object.values(links).map(l => l[0]), ...computedLinks]), [links, computedLinks])
  // A link can be missing at the date that is shown, and the edge leaves it out then
  const count = (link: ILink | undefined) => link != null ? counts.get(linkPair(link)) ?? 1 : 0

  return (<>
    {Object.keys(entities).map(s =>
      <ChartEntity key={s} entity={getEntity(s, date.DateFrom)!} data={data.nodes}></ChartEntity>
    )}
    {Object.keys(links).map(s => {
      const link = getLink(s, date.DateFrom)!
      return <ChartEdge key={s} link={link} data={data.edges} count={count(link)}></ChartEdge>
    })}
    {computedLinks.map(s =>
      <ChartEdge key={s.Id} link={s} data={data.edges} count={count(s)}></ChartEdge>
    )}
  </>
  )
}

// It takes all it needs from the store, so the chart around it drawing again does not make it go through all of them
export default memo(ContentRenderer)
