// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import iconService from '../../services/iconService'
import viewService from '../../services/viewService'
import Icon from './Icon'

interface Props {
  // The icon all of the entities have of their own, or nothing when they differ or have none
  selected?: string
  // Called with the icon, or with nothing to show the one of the type again
  onSelect: (icon?: string) => void
  // How many of the entities have their icon decided by a rule, which a chosen icon does not change
  ruled?: number
  // Twice as large icons, for the menu of the large button of the ribbon
  large?: boolean
}

// More would make the menu slow to open, and a search finds the rest
const SHOWN = 160

// The icons of the configuration to choose from quickly, and a search among all the icons of the library
export default function IconPicker (props: Props) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')

  const names = iconService.getNames()
  // The icons of the configuration are offered first, and give way to the results of a search
  const quick = viewService.getTheme().CustomIconPicklist ?? []
  const searching = query.trim() !== ''
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(w => w !== '')
    if (words.length === 0) {
      return names
    }
    // A whole word of the name comes first, then a word that starts with what is written, then any part of it
    const rank = (name: string) => {
      const parts = name.split('_')
      return words.reduce((sum, w) => sum + (parts.includes(w) ? 0 : parts.some(p => p.startsWith(w)) ? 1 : 2), 0)
    }
    const matching = names.filter(n => words.every(w => n.replaceAll('_', ' ').includes(w)))
    return matching.map(name => ({ name, rank: rank(name) })).sort((a, b) => a.rank - b.rank).map(m => m.name)
  }, [names, query])

  const quickPicks = !searching && quick.length > 0
  const shown = quickPicks ? quick : found.slice(0, SHOWN)
  const number = (n: number) => n.toLocaleString(i18n.language)

  const cell = 'm:flex m:items-center m:justify-center m:rounded m:hover:bg-blue-100 m:focus:outline-2 m:focus:outline-primary ' + (props.large ? 'm:w-14 m:h-14' : 'm:w-8 m:h-8')
  const grid = (icons: string[]) => (
    <div role="listbox" aria-label={t('icon')} className={'m:grid m:grid-cols-8 m:gap-0.5 m:overflow-y-auto ' + (props.large ? 'm:max-h-[29rem]' : 'm:max-h-64')}>
      {icons.map(name => (
        <button key={name} type="button" role="option" aria-selected={props.selected === name} title={name.replaceAll('_', ' ')}
          onClick={() => { props.onSelect(name) }}
          className={cell + (props.selected === name ? ' m:bg-blue-100 m:ring-1 m:ring-primary' : '')}>
          <Icon name={name} className={'m:text-gray-700 ' + (props.large ? 'm:w-10 m:h-10' : 'm:w-5 m:h-5')} />
        </button>
      ))}
    </div>
  )

  return (
    <div className={'m:p-2 m:text-left ' + (props.large ? 'm:w-[29rem]' : 'm:w-80')}>
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => { setQuery(e.target.value) }}
        // The keys of the menu and of the chart are for the menu, not for what is written here
        onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }}
        placeholder={t('search icons')}
        aria-label={t('search icons')}
        className="m:w-full m:mb-2 m:px-2 m:py-1 m:text-sm m:border m:border-gray-300 m:rounded"
      />
      {quickPicks && <div className="m:px-0.5 m:pb-1 m:text-xs m:font-semibold m:text-gray-600">{t('quick picks')}</div>}
      {grid(shown)}
      <p className="m:mt-1 m:text-xs m:text-gray-600">
        {found.length === 0
          ? t('no icons found')
          : t(searching ? 'hits shown' : 'icons shown', { shown: number(shown.length), count: number(found.length) })}
      </p>
      {props.ruled != null && props.ruled > 0 &&
        <p className="m:mt-1 m:text-xs m:text-gray-600">{t('icon set by rule', { count: props.ruled })}</p>}
      <div className="m:mt-2 m:pt-1 m:border-t m:border-gray-200">
        <button type="button" onClick={() => { props.onSelect(undefined) }}
          className="m:w-full m:flex m:items-center m:gap-2 m:px-1 m:py-1 m:text-sm m:text-gray-700 m:rounded m:hover:bg-blue-100">
          <Icon name="outlined_restart_alt" className="m:w-4 m:h-4" />
          {t('reset icon')}
        </button>
      </div>
    </div>
  )
}
