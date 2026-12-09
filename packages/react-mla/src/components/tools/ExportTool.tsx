// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, type ReactNode, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DateTime } from 'luxon'
import type { IExportTemplate } from '../../interfaces/configuration'
import configService from '../../services/configurationService'
import viewService from '../../services/viewService'
import useMainStore from '../../store/main-store'
import useExportStore, { ALL, NONE, choiceOf, exportTemplates } from '../../store/export-store'
import { type ExportGroup, allTemplate, exportGroups, fileName, templateHeaders, templatesFor, zipName } from '../../utils/export/build'
import { checkExportTemplate } from '../../utils/export/own-templates'
import { download } from '../../utils/import/download'
import { templateFile } from '../../utils/import/own-templates'
import { generateUUID } from '../../utils/utils'
import Icon from '../common/Icon'
import Modal from '../common/Modal'
import ExportTemplateDialog from '../modal/export/ExportTemplateDialog'
import type { ExportKind } from '../modal/export/export-draft'
import { plainWide } from './ImportParts'
import { primaryButton, sectionLabel } from './ToolParts'

// The columns shown under the choice of a type, the rest as a number
const SHOWN_COLUMNS = 5

const menuItem = 'm:flex m:w-full m:items-center m:gap-2 m:px-3 m:py-1.5 m:text-left m:text-[13px] m:cursor-pointer m:hover:bg-gray-100 m:focus:bg-gray-100 m:focus:outline-none'

// The icon of a type: that of the entity type, and a sign for relations, which have none of their own
function typeIcon (group: { typeId: string, kind: ExportGroup['kind'] }): string {
  return group.kind === 'entity' ? viewService.getView(group.typeId).Icon ?? 'help' : 'trending_flat'
}

function typeName (typeId: string): string {
  return configService.getThingConfiguration(typeId).Name
}

interface ChoiceProps {
  group: ExportGroup
  templates: IExportTemplate[]
  own: IExportTemplate[]
  choice: string
  template?: IExportTemplate
  // Whether templates may be made and changed
  makes: boolean
  onChoose: (choice: string) => void
  onNew: () => void
  onEdit: (template: IExportTemplate) => void
  onRemove: (template: IExportTemplate) => void
}

function OwnBadge () {
  const { t } = useTranslation()
  return <span className="m:shrink-0 m:rounded m:bg-gray-100 m:px-1.5 m:text-[11px] m:font-semibold m:text-gray-700">{t('own template')}</span>
}

// What is written of a type: all of its data, one of the templates of the type, or nothing
function ExportChoice (props: ChoiceProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const name = typeName(props.group.typeId)

  function close () {
    setOpen(false)
    opener.current?.focus()
  }

  function choose (choice: string) {
    props.onChoose(choice)
    close()
  }

  // Up and down move between the items, and Esc closes the menu
  function onMenuKey (e: KeyboardEvent<HTMLUListElement>) {
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role^=menuitem]')]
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

  function option (choice: string, icon: string, label: string, badge?: ReactNode) {
    const on = props.choice === choice
    return <li role="none" key={choice}>
      <button type="button" role="menuitemradio" aria-checked={on} autoFocus={on} onClick={() => { choose(choice) }}
        className={menuItem + (on ? ' m:bg-blue-50 m:font-semibold' : '')}>
        <Icon name={icon} className="m:w-4 m:h-4 m:shrink-0 m:text-primary" /><span className="m:truncate">{label}</span>{badge}
      </button>
    </li>
  }

  function action (icon: string, label: string, run: () => void, danger = false) {
    return <li role="none">
      <button type="button" role="menuitem" className={menuItem + (danger ? ' m:text-red-800' : '')} onClick={() => { close(); run() }}>
        <Icon name={icon} className={'m:w-4 m:h-4 m:shrink-0 ' + (danger ? '' : 'm:text-gray-700')} />{label}
      </button>
    </li>
  }

  // A template of this browser can be changed, shared and removed where it is chosen
  const chosenOwn = props.template != null && props.own.includes(props.template) ? props.template : undefined

  const shown = props.choice === NONE
    ? { icon: 'block', label: t('export none') }
    : props.template != null
      ? { icon: props.template.Icon ?? 'description', label: props.template.Name }
      : { icon: 'select_all', label: t('export all') }

  return <div className="m:relative">
    <button ref={opener} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={t('export choice', { name })}
      onClick={() => { setOpen(!open) }}
      className={'m:flex m:h-8 m:w-full m:items-center m:gap-1.5 m:rounded-md m:border m:border-gray-300 m:px-2 m:text-left m:text-[13px] m:cursor-pointer m:hover:bg-gray-50 ' +
        (props.choice === NONE ? 'm:bg-gray-50 m:text-gray-600' : 'm:bg-white')}>
      <Icon name={shown.icon} className="m:w-4 m:h-4 m:shrink-0 m:text-primary" />
      <span className="m:truncate">{shown.label}</span>
      {chosenOwn != null && <OwnBadge />}
      <Icon name={open ? 'expand_less' : 'expand_more'} className="m:ms-auto m:w-[18px] m:h-[18px] m:shrink-0 m:text-gray-500" />
    </button>
    {open && <>
      <div className="m:fixed m:inset-0 m:z-10" onClick={() => { setOpen(false) }} />
      <ul role="menu" aria-label={t('export choice', { name })} onKeyDown={onMenuKey}
        className="m:absolute m:left-0 m:right-0 m:top-9 m:z-20 m:rounded-md m:border m:border-gray-200 m:bg-white m:py-1 m:shadow-lg">
        {option(ALL, 'select_all', t('export all'))}
        {props.templates.length > 0 && <li role="presentation" className="m:px-3 m:pt-2 m:pb-1 m:text-[11px] m:font-bold m:uppercase m:tracking-wide m:text-gray-600">
          {t('export templates for', { name })}
        </li>}
        {props.templates.map(x => option(x.Id, x.Icon ?? 'description', x.Name, props.own.includes(x) ? <OwnBadge /> : undefined))}
        <li role="separator" className="m:my-1 m:border-t m:border-gray-200" />
        {option(NONE, 'block', t('export none'))}
        {chosenOwn != null && <>
          <li role="separator" className="m:my-1 m:border-t m:border-gray-200" />
          <li role="presentation" className="m:px-3 m:pt-1 m:pb-1 m:text-[11px] m:font-bold m:uppercase m:tracking-wide m:text-gray-600">{chosenOwn.Name}</li>
          {props.makes && action('edit', t('edit template') + '…', () => { props.onEdit(chosenOwn) })}
          {action('download', t('save as file'), () => { download(chosenOwn.Name + '.json', templateFile(chosenOwn, 'export'), 'application/json') })}
          {action('delete', t('template remove') + '…', () => { props.onRemove(chosenOwn) }, true)}
        </>}
        {props.makes && <>
          <li role="separator" className="m:my-1 m:border-t m:border-gray-200" />
          {action('add', t('export new template for', { name }), props.onNew)}
        </>}
      </ul>
    </>}
  </div>
}

// The export in the tool panel. It follows the selection of the chart: a row for each type, where the user chooses what is
// written of it, and then the file. One type gives a csv file, more than one a zip with a csv file for each
function ExportTool () {
  const { t } = useTranslation()
  const entities = useMainStore(s => s.selectedEntities)
  const links = useMainStore(s => s.selectedLinks)
  const choices = useExportStore(s => s.choices)
  const done = useExportStore(s => s.done)
  const own = useExportStore(s => s.own)
  const groups = useMemo(() => exportGroups(entities, links), [entities, links])
  const templates = useMemo(() => exportTemplates(own), [own])
  // Templates are made by those who may, the others only use them
  const makes = configService.getConfiguration().Menu?.Archive?.ExportTemplates !== false
  const [dialog, setDialog] = useState<{ template?: IExportTemplate, type?: { typeId: string, kind: ExportKind } }>()
  const [removing, setRemoving] = useState<IExportTemplate>()
  const [templateError, setTemplateError] = useState<string>()
  const templateInput = useRef<HTMLInputElement>(null)

  // A template of the configuration with the same id is not replaced, the one read in gets an id of its own
  function readTemplate (chosen: File | undefined) {
    if (chosen == null) return
    setTemplateError(undefined)
    void chosen.text().then(text => {
      const checked = checkExportTemplate(text)
      if ('reason' in checked) {
        setTemplateError(checked.reason)
        return
      }
      const fromConfig = configService.getExportTemplates().some(x => x.Id === checked.template.Id)
      useExportStore.getState().saveTemplate(fromConfig ? { ...checked.template, Id: generateUUID() } : checked.template)
    }, () => { setTemplateError(t('import could not read file')) })
  }

  const quiet = 'm:inline-flex m:items-center m:gap-1 m:text-[12.5px] m:font-medium m:text-blue-800 m:hover:underline m:cursor-pointer'
  // Quiet links at the bottom, so that no one thinks a template has to be made to export. A new template is for the first type
  // of the selection
  const footer = makes && <div className="m:mt-auto m:flex m:flex-col m:gap-2 m:px-3 m:py-2.5 m:border-t m:border-gray-200">
    <input ref={templateInput} type="file" accept=".json,application/json" className="m:hidden" aria-label={t('template read')}
      onChange={(e) => { readTemplate(e.target.files?.[0]); e.target.value = '' }} />
    <span className="m:flex m:flex-wrap m:items-center m:gap-x-3 m:gap-y-1">
      <span className="m:text-[12px] m:font-medium m:text-gray-500">{t('templates')}</span>
      <button type="button" className={quiet} onClick={() => { setDialog({ type: groups[0] }) }}>
        <Icon name="add" className="m:w-4 m:h-4" />{t('new template')}
      </button>
      <button type="button" className={quiet} onClick={() => { templateInput.current?.click() }}>
        <Icon name="folder_open" className="m:w-4 m:h-4" />{t('template read')}
      </button>
    </span>
    {templateError && <span role="alert" className="m:flex m:items-start m:gap-1.5 m:text-[12px] m:text-red-800">
      <Icon name="error" className="m:w-4 m:h-4 m:shrink-0 m:text-red-700" />{templateError}
    </span>}
  </div>

  const extras = <>
    {footer}
    {dialog != null && <ExportTemplateDialog template={dialog.template} type={dialog.type} onClose={() => { setDialog(undefined) }} />}
    {removing != null && <Modal show mode="accept" title={t('template remove title')} positiveLabel={t('template remove')}
      onPositive={() => { useExportStore.getState().removeTemplate(removing.Id); setRemoving(undefined) }} onNegative={() => { setRemoving(undefined) }}>
      <p className="m:p-4 m:text-[14px]">{t('template remove text', { name: removing.Name })}</p>
    </Modal>}
  </>

  if (done != null) {
    return <div className="m:flex m:flex-col m:min-h-full">
      <div className="m:flex m:flex-col m:gap-4 m:px-3 m:py-3">
        <div role="status" className="m:flex m:flex-col m:gap-2.5 m:rounded-lg m:border m:border-green-200 m:bg-green-50 m:p-3">
          <span className="m:flex m:items-start m:gap-2">
            <Icon name="check_circle" className="m:w-5 m:h-5 m:shrink-0 m:text-green-700" />
            <span className="m:flex m:flex-col m:min-w-0">
              <span className="m:text-[14px] m:font-semibold m:leading-5">{t('export saved')}</span>
              <span className="m:text-[12px] m:text-gray-700 m:truncate" title={done.name}>{done.name}</span>
            </span>
          </span>
          <ul className="m:flex m:flex-col">
            {done.files.map(x => <li key={x.name} className="m:flex m:items-center m:gap-2 m:py-1 m:border-t m:border-green-200 m:text-[13px]">
              <Icon name={typeIcon(x)} className="m:w-4 m:h-4 m:shrink-0 m:text-primary" />
              <span className="m:truncate">{x.name}</span>
              <span className="m:ms-auto m:font-semibold m:tabular-nums">{x.count}</span>
            </li>)}
          </ul>
        </div>
        <button type="button" className={plainWide} onClick={() => { useExportStore.getState().again() }}>
          <Icon name="download" className="m:w-[18px] m:h-[18px]" />{t('export again')}
        </button>
      </div>
      {extras}
    </div>
  }

  if (groups.length === 0) {
    return <div className="m:flex m:flex-col m:min-h-full">
      <div className="m:flex m:flex-col m:gap-3 m:px-3 m:py-3">
        <span className={sectionLabel}>{t('export selected')}</span>
        <div className="m:flex m:flex-col m:items-center m:gap-2 m:rounded-lg m:border m:border-dashed m:border-gray-300 m:px-3 m:py-6 m:text-center">
          <Icon name="select" className="m:w-6 m:h-6 m:text-gray-500" />
          <span className="m:text-[13px] m:text-gray-700">{t('export select first')}</span>
        </div>
        <button type="button" className={primaryButton} disabled>{t('export')}</button>
      </div>
      {extras}
    </div>
  }

  const chosen = groups.map(group => ({ group, ...choiceOf(group, choices) }))
  const included = chosen.filter(x => x.choice !== NONE)
  const count = included.reduce((sum, x) => sum + x.group.things.length, 0)
  const total = groups.reduce((sum, x) => sum + x.things.length, 0)
  const single = included.length === 1 ? fileName(typeName(included[0].group.typeId), included[0].template?.Name) : undefined

  return <div className="m:flex m:flex-col m:min-h-full">
    <span className={sectionLabel + ' m:px-3 m:pt-3 m:pb-1'}>{t('export selected')} · {total}</span>
    {chosen.map(({ group, choice, template }) => {
      const name = typeName(group.typeId)
      const headers = templateHeaders(template ?? allTemplate(group))
      return <section key={group.kind + group.typeId} aria-label={name} className="m:flex m:flex-col m:gap-1.5 m:px-3 m:py-2.5 m:border-b m:border-gray-200">
        <span className="m:flex m:items-center m:gap-2 m:text-[13px]">
          <Icon name={typeIcon(group)} className="m:w-[18px] m:h-[18px] m:shrink-0 m:text-primary" />
          <span className="m:truncate">{name}</span>
          <span className="m:ms-auto m:font-bold m:tabular-nums">{group.things.length}</span>
        </span>
        <ExportChoice group={group} templates={templatesFor(templates, group)} own={own} choice={choice} template={template} makes={makes}
          onChoose={(x) => { useExportStore.getState().choose(group.typeId, x) }}
          onNew={() => { setDialog({ type: group }) }} onEdit={(x) => { setDialog({ template: x }) }} onRemove={setRemoving} />
        {choice !== NONE && <span className="m:flex m:flex-wrap m:gap-1" aria-label={t('export columns')}>
          {headers.slice(0, SHOWN_COLUMNS).map((x, i) => <span key={i}
            className="m:rounded m:border m:border-gray-200 m:bg-gray-50 m:px-1.5 m:text-[11.5px] m:text-gray-800">{x}</span>)}
          {headers.length > SHOWN_COLUMNS && <span className="m:px-1 m:text-[11.5px] m:text-gray-600">+{headers.length - SHOWN_COLUMNS}</span>}
        </span>}
      </section>
    })}
    <div className="m:flex m:flex-col m:gap-3 m:px-3 m:py-3">
      <span className={sectionLabel}>{t('export file')}</span>
      {included.length === 0
        ? <span className="m:text-[13px] m:text-gray-600">{t('export nothing chosen')}</span>
        : <span className="m:flex m:items-start m:gap-2">
          <Icon name={single != null ? 'description' : 'folder_zip'} className="m:w-5 m:h-5 m:shrink-0 m:text-primary" />
          <span className="m:flex m:flex-col m:min-w-0">
            <span className="m:text-[13px] m:font-semibold m:truncate">{single ?? zipName(DateTime.now())}</span>
            <span className="m:text-[12px] m:text-gray-600">{t('export files', { count: included.length })}</span>
          </span>
        </span>}
      <button type="button" className={primaryButton + ' m:flex m:items-center m:justify-center m:gap-2'} disabled={count === 0}
        onClick={() => { useExportStore.getState().run(groups) }}>
        <Icon name="download" className="m:w-[18px] m:h-[18px]" />{t('export count', { count })}
      </button>
    </div>
    {extras}
  </div>
}

export default ExportTool
