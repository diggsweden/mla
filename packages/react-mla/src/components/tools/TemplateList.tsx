// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IImportTemplate } from '../../interfaces/configuration'
import useImportStore from '../../store/import-store'
import { download } from '../../utils/import/download'
import { templateFile } from '../../utils/import/own-templates'
import Icon from '../common/Icon'
import Modal from '../common/Modal'
import { sectionLabel } from './ToolParts'

// More templates than this are hard to find without a search
const SEARCH_FROM = 9

const menuItem = 'm:flex m:w-full m:items-center m:gap-2 m:px-3 m:py-1.5 m:text-left m:text-[13px] m:cursor-pointer m:hover:bg-gray-100 m:focus:bg-gray-100 m:focus:outline-none'

interface Props {
  templates: IImportTemplate[]
  own: IImportTemplate[]
  chosen?: IImportTemplate
  // Whether templates may be changed, as they are made by those who may
  makes: boolean
  onChoose: (template: IImportTemplate) => void
  onEdit: (template: IImportTemplate) => void
}

// The templates to choose from. Those of this browser have a menu to change, share and remove them; those of the configuration have none
export default function TemplateList (props: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<string>()
  const [removing, setRemoving] = useState<IImportTemplate>()
  const opener = useRef<HTMLButtonElement>(null)

  const words = query.toLowerCase().split(/\s+/).filter(w => w !== '')
  const shown = props.templates.filter(x => words.every(w => (x.Name + ' ' + x.Description).toLowerCase().includes(w)))

  function close () {
    setMenu(undefined)
    opener.current?.focus()
  }

  // Up and down move between the items, and Esc closes the menu
  function onMenuKey (e: KeyboardEvent<HTMLUListElement>) {
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]')]
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(at + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(at - 1 + items.length) % items.length]?.focus()
    }
  }

  return <>
    <span className={sectionLabel + ' m:px-3 m:pt-3 m:pb-1'}>{t('import what')}</span>
    {props.templates.length >= SEARCH_FROM && <div className="m:px-3 m:pb-2">
      <input type="search" value={query} onChange={(e) => { setQuery(e.target.value) }} aria-label={t('template search')} placeholder={t('template search')}
        className="m:h-8 m:w-full m:rounded-md m:border m:border-gray-300 m:bg-white m:px-2 m:text-[13px]" />
    </div>}
    {shown.length === 0 && <p className="m:px-3 m:py-2 m:text-[13px] m:text-gray-600">{t('template no match', { query })}</p>}
    <div role="radiogroup" aria-label={t('import what')} className="m:flex m:flex-col">
      {shown.map(x => {
        const on = props.chosen?.Id === x.Id
        const own = props.own.includes(x)
        return <div key={x.Id} className="m:relative m:border-b m:last:border-b-0 m:border-gray-100">
          <button type="button" role="radio" aria-checked={on} onClick={() => { props.onChoose(x) }}
            className={'m:flex m:w-full m:items-start m:gap-2.5 m:px-3 m:py-2.5 m:text-left m:cursor-pointer ' + (own ? 'm:pr-10 ' : '') + (on ? 'm:bg-blue-50' : 'm:hover:bg-gray-50')}>
            <span className={'m:mt-0.5 m:w-4 m:h-4 m:shrink-0 m:rounded-full m:border-gray-500 ' + (on ? 'm:border-[5px] m:border-blue-600' : 'm:border-[1.5px]')} />
            <Icon name={x.Icon ?? 'upload_file'} className="m:w-[18px] m:h-[18px] m:shrink-0 m:text-primary" />
            <span className="m:flex m:flex-col m:gap-0.5 m:min-w-0">
              <span className="m:flex m:items-center m:gap-1.5 m:text-[13px] m:font-semibold">{x.Name}
                {own && <span className="m:rounded m:bg-gray-100 m:px-1.5 m:text-[11px] m:font-semibold m:text-gray-700">{t('own template')}</span>}
              </span>
              <span className="m:text-[12px] m:text-gray-600">{x.Description}</span>
            </span>
          </button>
          {own && <button type="button" aria-label={t('template more', { name: x.Name })} aria-haspopup="menu" aria-expanded={menu === x.Id}
            onClick={(e) => { opener.current = e.currentTarget; setMenu(menu === x.Id ? undefined : x.Id) }}
            className="m:absolute m:right-2 m:top-2 m:flex m:h-7 m:w-7 m:items-center m:justify-center m:rounded m:text-gray-700 m:cursor-pointer m:hover:bg-gray-200">
            <Icon name="more_horiz" className="m:w-5 m:h-5" />
          </button>}
          {menu === x.Id && <>
            <div className="m:fixed m:inset-0 m:z-10" onClick={() => { setMenu(undefined) }} />
            <ul role="menu" aria-label={x.Name} onKeyDown={onMenuKey}
              className="m:absolute m:right-2 m:top-10 m:z-20 m:min-w-44 m:rounded-md m:border m:border-gray-200 m:bg-white m:py-1 m:shadow-lg">
              {props.makes && <li role="none"><button type="button" role="menuitem" autoFocus className={menuItem} onClick={() => { setMenu(undefined); props.onEdit(x) }}>
                <Icon name="edit" className="m:w-4 m:h-4 m:text-gray-700" />{t('edit template')}…
              </button></li>}
              <li role="none"><button type="button" role="menuitem" autoFocus={!props.makes} className={menuItem} onClick={() => { close(); download(x.Name + '.json', templateFile(x), 'application/json') }}>
                <Icon name="download" className="m:w-4 m:h-4 m:text-gray-700" />{t('save as file')}
              </button></li>
              <li role="none"><button type="button" role="menuitem" className={menuItem + ' m:text-red-800'} onClick={() => { setMenu(undefined); setRemoving(x) }}>
                <Icon name="delete" className="m:w-4 m:h-4" />{t('template remove')}…
              </button></li>
            </ul>
          </>}
        </div>
      })}
    </div>
    {removing != null && <Modal show mode="accept" title={t('template remove title')} positiveLabel={t('template remove')}
      onPositive={() => { useImportStore.getState().removeTemplate(removing.Id); setRemoving(undefined) }} onNegative={() => { setRemoving(undefined) }}>
      <p className="m:p-4 m:text-[14px]">{t('template remove text', { name: removing.Name })}</p>
    </Modal>}
  </>
}
