// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, type ReactNode, type SyntheticEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import useAppStore from '../../store/app-store'
import useMainStore from '../../store/main-store'
import useSearchStore from '../../store/search-state'
import configService from '../../services/configurationService'
import viewService from '../../services/viewService'
import type { IEntity, ILink, LinkDashStyle } from '../../interfaces/data-models'
import type { IColor } from '../../interfaces/configuration/theme-configuration'
import { getId } from '../../utils/utils'
import { shortestPath } from '../../utils/dijkstra'
import { control } from '../../utils/shortcut'
import {
  endsOf, entityIcons, neighboursOf, selectType, serviceChoices, setEntityIcon, setIconColor, setLinkColor, setLinkStyle, setLinkWidth, setMarkColor, setShownOnMap
} from '../../utils/chart-actions'
import { allows, nameOf, toDirection, toLinkDirection } from '../modal/link-utils'
import { DirectionButtons } from '../modal/link-parts'
import ColorPalette from './ColorPalette'
import IconPicker from './IconPicker'
import type { IShape, StrokeStyle } from '../../interfaces/data-models/shape'
import { DEFAULT_FONT_SIZE, DEFAULT_STROKE_WIDTH, FONT_SIZES, STROKE_STYLES, STROKE_WIDTHS, commonValue, fitText } from '../chart/shapes/shape-render'
import { DEFAULT_LINK_WIDTH } from '../../utils/vis-data-utils'
import { Item, Section, Separator } from './menu-parts'
import Icon from './Icon'

interface Props {
  delete?: () => void
  copy?: () => void
  paste?: () => void
}

function Submenu (props: { anchor: HTMLElement | null, children: ReactNode, onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ left: number, top: number } | undefined>()
  useLayoutEffect(() => {
    if (props.anchor == null || ref.current == null) return
    const row = props.anchor.getBoundingClientRect()
    const { width, height } = ref.current.getBoundingClientRect()
    const left = row.right + width + 4 > window.innerWidth ? row.left - width - 4 : row.right + 4
    const top = Math.max(8, Math.min(row.top - 5, window.innerHeight - height - 8))
    setPosition({ left, top })
  }, [props.anchor])

  function onKeyDown (e: KeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      e.preventDefault()
      e.stopPropagation()
      props.onClose()
      props.anchor?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])
      if (items.length === 0) return
      e.preventDefault()
      e.stopPropagation()
      const index = items.indexOf(e.target as HTMLElement)
      items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
  }

  return (
    <div ref={ref} data-submenu="" role="menu" onKeyDown={onKeyDown}
      style={{ left: position?.left ?? -9999, top: position?.top ?? -9999 }}
      className="m:fixed m:z-50 m:bg-white m:border m:border-gray-300 m:rounded-lg m:shadow-lg m:p-1 m:text-gray-900">
      {props.children}
    </div>
  )
}

const DASHES: Record<LinkDashStyle, string | undefined> = { LINE: undefined, DASHED: '4 2', DOTTED: '1.5 2' }
function LinePicture (props: { style: LinkDashStyle }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <line x1="1" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1.5" strokeDasharray={DASHES[props.style]} />
    </svg>
  )
}

// The line of a shape, with its pattern shortened to fit the small picture
const SHAPE_DASHES: Record<StrokeStyle, string | undefined> = { solid: undefined, dashed: '4 2', dotted: '0.1 3' }
function StrokePicture (props: { width: number, style: StrokeStyle }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <line x1="2" y1="8" x2="14" y2="8" stroke="currentColor" strokeWidth={Math.min(props.width, 6)}
        strokeDasharray={SHAPE_DASHES[props.style]} strokeLinecap={props.style === 'dotted' ? 'round' : 'butt'} />
    </svg>
  )
}

function Header (props: { icon?: string, color?: string, text?: string, name: string, type?: string }) {
  return (
    <div className="m:flex m:items-center m:gap-2.5 m:px-2.5 m:pt-1.5 m:pb-2.5 m:mb-1 m:-mx-1 m:border-b m:border-gray-200">
      <span className="m:w-7 m:h-7 m:shrink-0 m:rounded-full m:bg-gray-100 m:flex m:items-center m:justify-center m:text-[13px] m:font-bold m:text-primary">
        {props.icon != null ? <Icon name={props.icon} color={props.color} className="m:w-4 m:h-4" /> : props.text}
      </span>
      <span className="m:flex m:flex-col m:min-w-0">
        <span className="m:text-[14px] m:font-semibold m:leading-tight m:truncate m:text-gray-900">{props.name}</span>
        {props.type != null && <span className="m:text-[12px] m:text-gray-600 m:truncate">{props.type}</span>}
      </span>
    </div>
  )
}

function typeCounts (entities: IEntity[]): string {
  const counts = new Map<string, number>()
  for (const e of entities) {
    const name = configService.getTypeName(e)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts].map(([name, count]) => count + ' ' + name).join(' · ')
}

export default function ContextMenu (props: Props) {
  const { t } = useTranslation()
  const position = useAppStore((state) => state.contextmenuPosition)
  const chartPosition = useAppStore((state) => state.contextmenuChartPosition)
  const hideContextMenu = useAppStore((state) => state.hideContextMenu)
  const geoFeature = useAppStore((state) => state.selectedGeoFeature)
  const setPropertiesClosed = useAppStore((state) => state.setPropertiesClosed)
  const startLinkFrom = useAppStore((state) => state.startLinkFrom)
  const setDrawnLink = useAppStore((state) => state.setDrawnLink)
  const requestEntity = useAppStore((state) => state.requestEntity)

  const selectedIds = useMainStore((state) => state.selectedIds)
  const selectedEntities = useMainStore((state) => state.selectedEntities)
  const selectedLinks = useMainStore((state) => state.selectedLinks)
  const selectedShapeIds = useMainStore((state) => state.selectedShapeIds)
  const shapes = useMainStore((state) => state.shapes)
  const updateShapes = useMainStore((state) => state.updateShapes)
  const entities = useMainStore((state) => state.entities)
  const links = useMainStore((state) => state.links)
  const data = useMainStore((state) => state.data)
  const network = useMainStore((state) => state.network)
  const setSelected = useMainStore((state) => state.setSelected)
  const updateLink = useMainStore((state) => state.updateLink)
  const setExploreTool = useSearchStore((state) => state.setExploreTool)
  const performExplore = useSearchStore((state) => state.explore)

  const config = configService.getConfiguration()
  const theme = viewService.getTheme()
  const canCreate = config.Menu?.Start?.Create !== false
  const canUseTools = config.Menu?.Start?.Tools !== false

  const menu = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number, top: number } | undefined>()
  const [submenu, setSubmenu] = useState<{ key: string, anchor: HTMLElement } | undefined>()

  const services = useMemo(() => {
    return configService.getSearchServices().filter(s => s.Parameters.EntityTypes != null || s.Parameters.GeoData != null)
  }, [])
  const choices = useMemo(() => serviceChoices(services, selectedEntities, t), [services, selectedEntities, t])
  const areaServices = useMemo(() => services.filter(s => s.Parameters.GeoData != null), [services])

  const open = position != null

  // The chart does not see the mouse leave under the menu, so its tooltip is hidden here
  useLayoutEffect(() => {
    if (!open || menu.current == null) {
      setPlace(undefined)
      setSubmenu(undefined)
      return
    }
    const { width, height } = menu.current.getBoundingClientRect()
    const left = position.x + width > window.innerWidth - 8 ? Math.max(8, position.x - width) : position.x
    const top = position.y + height > window.innerHeight - 8 ? Math.max(8, window.innerHeight - height - 8) : position.y
    setPlace({ left, top })
    document.querySelectorAll<HTMLElement>('.vis-tooltip').forEach(e => { e.style.visibility = 'hidden' })
  }, [open, position])

  const shown = place != null
  useEffect(() => {
    if (shown) {
      menu.current?.querySelector<HTMLElement>('[data-menu-item]:not([aria-disabled])')?.focus({ preventScroll: true })
    }
  }, [shown])

  if (position == null) {
    return null
  }

  // The shortcuts of the chart need the focus back on it
  function close () {
    hideContextMenu()
    document.querySelector<HTMLElement>('.vis-network')?.focus({ preventScroll: true })
  }

  function run (action: () => void) {
    return () => {
      close()
      action()
    }
  }

  // Passed on to the chart, so that a right click elsewhere opens the menu there
  function hide (e: React.MouseEvent) {
    e.preventDefault()
    hideContextMenu()
    document.body.dispatchEvent(new CustomEvent('contextMenuClick', {
      detail: { x: e.clientX, y: e.clientY, button: e.button }
    }))
  }

  function openSubmenu (key: string) {
    return (e: SyntheticEvent) => {
      const anchor = e.currentTarget as HTMLElement
      if (submenu?.key !== key) {
        setSubmenu({ key, anchor })
      }
    }
  }
  function closeSubmenu () {
    return () => { setSubmenu(undefined) }
  }

  function onKeyDown (e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    const target = e.target as HTMLElement
    if (target.closest('[data-submenu]') != null) {
      return
    }
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])
      .filter(item => item.closest('[data-submenu]') == null)
    const index = items.indexOf(target)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      const next = items[(index + step + items.length) % items.length]
      next?.focus()
      setSubmenu(undefined)
    } else if (e.key === 'ArrowRight' && target.getAttribute('aria-haspopup') != null) {
      e.preventDefault()
      target.click()
      window.setTimeout(() => {
        menu.current?.querySelector<HTMLElement>('[data-submenu] button')?.focus()
      })
    }
  }

  function explore (serviceId: string) {
    setExploreTool(serviceId)
    void performExplore()
  }

  function selectInArea () {
    const result = [] as string[]
    if (geoFeature?.Bounds != null) {
      Object.values(entities).forEach(e => {
        const entity = e[0]
        if (entity.Coordinates != null && geoFeature.Bounds!.contains(entity.Coordinates)) {
          result.push(getId(entity))
        }
      })
    }
    setSelected(result)
  }

  function palette (key: string, colors: IColor[] | undefined, onSelect: (color?: string) => void, options: { kind?: 'text' | 'shape', noneLabel?: string, noReset?: boolean } = {}) {
    return submenu?.key === key && (
      <Submenu anchor={submenu.anchor} onClose={() => { setSubmenu(undefined) }}>
        <ColorPalette colors={colors} {...options} onSelect={(color) => { close(); onSelect(color) }} />
      </Submenu>
    )
  }

  const copyLabel = (count: number) => count > 1 ? t('copy') + ' ' + count : t('copy')
  const deleteLabel = (count: number) => count > 1 ? t('delete') + ' ' + count : t('delete')
  const count = selectedEntities.length + selectedLinks.length + selectedShapeIds.length

  const edit = (
    <>
      <Separator />
      {count > 0 && <Item icon="content_copy" label={copyLabel(count)} hint={control('C')} onClick={run(() => props.copy?.())} />}
      <Item icon="content_paste" label={t('paste')} hint={control('V')} onClick={run(() => props.paste?.())} />
      {count > 0 && <>
        <Separator />
        <Item icon="delete" danger label={deleteLabel(count)} hint="Del" onClick={run(() => props.delete?.())} />
      </>}
    </>
  )

  const iconColor = <>
    <Item icon="switch_account" label={t('icon')} submenu open={submenu?.key === 'icon'} onOpen={openSubmenu('icon')} />
    {submenu?.key === 'icon' &&
      <Submenu anchor={submenu.anchor} onClose={() => { setSubmenu(undefined) }}>
        <IconPicker {...entityIcons(selectedEntities, useAppStore.getState().currentViewConfiguration)} onSelect={(icon) => { close(); setEntityIcon(selectedEntities, icon) }} />
      </Submenu>}
    <Item icon="palette" label={t('icon color')} submenu open={submenu?.key === 'color'} onOpen={openSubmenu('color')} />
    {palette('color', theme.CustomIconColorPicklist, (color) => { setIconColor(selectedEntities, color) })}
    <Item icon="category" label={t('mark')} submenu open={submenu?.key === 'mark'} onOpen={openSubmenu('mark')} />
    {palette('mark', theme.CustomContourColorPicklist, (color) => { setMarkColor(selectedEntities, color) })}
  </>

  const linkColor = <>
    <Item icon="palette" label={t('color')} submenu open={submenu?.key === 'color'} onOpen={openSubmenu('color')} />
    {palette('color', theme.CustomIconColorPicklist, (color) => { setLinkColor(selectedLinks, color) })}
  </>

  const properties = <Item icon="info" label={t('properties')} onClick={run(() => { setPropertiesClosed(false) })} onOpen={closeSubmenu()} />

  let content: ReactNode
  if (geoFeature != null) {
    content = (
      <>
        <Header icon="location_on" name={geoFeature.Point != null ? geoFeature.Point.lat.toFixed(5) + ', ' + geoFeature.Point.lng.toFixed(5) : t('area')} />
        {areaServices.length > 0 && <>
          <Section label={t('fetch')} />
          {areaServices.map(s => <Item key={s.Id} icon={s.Icon} label={s.Name} title={s.Description} onClick={run(() => { explore(s.Id) })} />)}
        </>}
        {geoFeature.Bounds != null && <>
          <Separator />
          <Item icon="select_all" label={t('select')} onClick={run(selectInArea)} />
        </>}
        {edit}
      </>
    )
  } else if (selectedEntities.length > 0) {
    const one = selectedEntities.length === 1 && count === 1 ? selectedEntities[0] : undefined
    const view = one != null ? viewService.getView(one.TypeId, one.GlobalType) : undefined
    const rule = one != null ? viewService.getRule(one, useAppStore.getState().currentViewConfiguration) : undefined
    const types = [...new Set(selectedEntities.map(e => e.TypeId))]
    const pair = selectedEntities.length === 2 ? selectedEntities : undefined
    const linkTypes = pair != null ? config.Domain.LinkTypes.filter(l => allows(l, pair[0], pair[1])) : []
    const onMap = config.MapConfiguration != null ? selectedEntities.filter(e => e.Coordinates != null) : []
    content = (
      <>
        {one != null
          ? <Header icon={viewService.getEntityIcon(one, useAppStore.getState().currentViewConfiguration)} color={one.Color ?? rule?.Color ?? view?.Color} name={nameOf(one)} type={configService.getTypeName(one)} />
          : <Header text={String(count)} name={t('n selected', { count })}
            type={[typeCounts(selectedEntities), selectedLinks.length > 0 ? t('n relations', { count: selectedLinks.length }) : ''].filter(x => x !== '').join(' · ')} />}

        {choices.length > 0 && <>
          <Section label={t('fetch')} />
          {choices.map(c => (
            <Item key={c.service.Id} icon={c.service.Icon} label={c.service.Name} title={c.service.Description} reason={c.reason}
              hint={selectedEntities.length > 1 ? String(c.count) : undefined} onOpen={closeSubmenu()}
              onClick={run(() => { explore(c.service.Id) })} />
          ))}
          <Separator />
        </>}

        {canCreate && one != null &&
          <Item icon="conversion_path" label={t('draw link from here')} title={t('draw link from here help')} onOpen={closeSubmenu()}
            onClick={run(() => { setSelected([]); startLinkFrom(getId(one)) })} />}
        {canCreate && one == null &&
          <Item icon="add_link" label={t('new link')} onOpen={closeSubmenu()}
            reason={pair == null ? t('two entities') : linkTypes.length === 0 ? t('no link type') : undefined}
            onClick={run(() => { if (pair != null) setDrawnLink({ from: getId(pair[0]), to: getId(pair[1]) }) })} />}
        {canUseTools && one == null &&
          <Item icon="route" label={t('find link')} title={t('find link desc')} reason={pair == null ? t('two entities') : undefined} onOpen={closeSubmenu()}
            onClick={run(() => {
              if (pair == null) return
              const path = shortestPath(data.edges, getId(pair[0]), getId(pair[1]))
              const edges = data.edges.get().filter(e => path.some((id, i) => (e.from === id && e.to === path[i + 1]) || (e.to === id && e.from === path[i + 1])))
              setSelected([...path, ...edges.map(e => String(e.id))])
            })} />}
        <Item icon="select_all" onOpen={closeSubmenu()}
          label={types.length === 1 ? t('select all of type', { type: configService.getTypeName(selectedEntities[0]) }) : t('select all of these types')}
          onClick={run(() => { types.forEach(selectType) })} />
        <Item icon="hub" label={t('select neighbours')} title={t('select neighbours desc')} onOpen={closeSubmenu()}
          onClick={run(() => { setSelected([...new Set([...selectedIds, ...neighboursOf(selectedIds, data.edges.get())])]) })} />

        <Separator />
        <Section label={t('appearance')} />
        {iconColor}
        <Separator />
        {onMap.some(e => e.ShowOnMap !== true) &&
          <Item icon="add_location_alt" label={t('show on map')} onOpen={closeSubmenu()} onClick={run(() => { setShownOnMap(onMap, true) })} />}
        {onMap.some(e => e.ShowOnMap === true) &&
          <Item icon="wrong_location" label={t('hide on map')} onOpen={closeSubmenu()} onClick={run(() => { setShownOnMap(onMap, false) })} />}
        {properties}
        {edit}
      </>
    )
  } else if (selectedLinks.length > 0) {
    const one = selectedLinks.length === 1 ? selectedLinks[0] : undefined
    const from = one != null ? entities[one.FromEntityId + one.FromEntityTypeId]?.[0] : undefined
    const to = one != null ? entities[one.ToEntityId + one.ToEntityTypeId]?.[0] : undefined
    const styles: Array<{ style: LinkDashStyle, label: string }> = [
      { style: 'LINE', label: t('solid') }, { style: 'DASHED', label: t('dashed') }, { style: 'DOTTED', label: t('dotted') }
    ]
    const current = new Set(selectedLinks.map(l => l.Style ?? 'LINE'))
    const currentStyle = current.size === 1 ? styles.find(s => current.has(s.style)) : undefined
    const linkWidth = commonValue(selectedLinks.map(l => l.Width ?? DEFAULT_LINK_WIDTH))
    const linkName = (link: ILink) => link.LabelShort?.trim() || configService.getTypeName(link)
    content = (
      <>
        {one != null
          ? <Header icon="link" name={linkName(one)} type={from != null && to != null ? nameOf(from) + (one.Direction === 'FROM' ? ' ← ' : one.Direction === 'BOTH' ? ' ↔ ' : one.Direction === 'TO' ? ' → ' : ' – ') + nameOf(to) : configService.getTypeName(one)} />
          : <Header text={String(selectedLinks.length)} name={t('n relations', { count: selectedLinks.length })} />}
        {one != null && from != null && to != null &&
          <div className="m:px-2.5 m:pt-1.5 m:pb-2" onMouseEnter={closeSubmenu()}>
            <DirectionButtons compact direction={toLinkDirection[one.Direction ?? 'NONE']} first={from} second={to}
              onChange={(d) => { updateLink({ ...one, Direction: toDirection[d] }) }} />
          </div>}
        <Separator />
        <Section label={t('appearance')} />
        {linkColor}
        <Item icon="line_weight" label={t('line width')} submenu open={submenu?.key === 'width'} onOpen={openSubmenu('width')} />
        {submenu?.key === 'width' &&
          <Submenu anchor={submenu.anchor} onClose={() => { setSubmenu(undefined) }}>
            <div className="m:w-44">
              {STROKE_WIDTHS.map(width => (
                <Item key={width} picture={<StrokePicture width={width} style="solid" />} label={width + ' px'} checked={linkWidth === width}
                  onClick={run(() => { setLinkWidth(selectedLinks, width) })} />
              ))}
            </div>
          </Submenu>}
        <Item icon="line_style" label={t('line style')} submenu open={submenu?.key === 'line'} onOpen={openSubmenu('line')} />
        {submenu?.key === 'line' &&
          <Submenu anchor={submenu.anchor} onClose={() => { setSubmenu(undefined) }}>
            <div className="m:w-44">
              {styles.map(s => (
                <Item key={s.style} picture={<LinePicture style={s.style} />} label={s.label}
                  checked={currentStyle?.style === s.style} onClick={run(() => { setLinkStyle(selectedLinks, s.style) })} />
              ))}
            </div>
          </Submenu>}
        <Separator />
        <Item icon="select_all" label={t('select ends')} onOpen={closeSubmenu()}
          onClick={run(() => { setSelected([...new Set([...selectedIds, ...endsOf(selectedLinks)])]) })} />
        {properties}
        {edit}
      </>
    )
  } else if (selectedShapeIds.length > 0) {
    // The same choices as under Utseende on Start, for the selected shapes
    const selectedShapes = shapes.filter(shape => selectedShapeIds.includes(shape.Id))
    const texts = selectedShapes.filter(shape => shape.Type === 'text')
    const filled = selectedShapes.filter(shape => shape.Type !== 'line')
    // The line around a text box, a rectangle or an ellipse is its border, and a line is only a line
    const lineNames = filled.length === selectedShapes.length
      ? { color: t('border color'), type: t('border type') }
      : filled.length === 0
        ? { color: t('line color'), type: t('line kind') }
        : { color: t('outline'), type: t('line type') }
    const change = (of: IShape[], update: (shape: IShape) => IShape) => { updateShapes(...of.map(update)) }
    const kinds: Record<IShape['Type'], { icon: string, label: string }> = {
      text: { icon: 'format_shapes', label: t('textbox') },
      rectangle: { icon: 'rectangle', label: t('rectangle') },
      ellipse: { icon: 'circle', label: t('ellipse') },
      line: { icon: 'horizontal_rule', label: t('line') }
    }
    const one = selectedShapes.length === 1 && count === 1 ? selectedShapes[0] : undefined
    const fontSize = commonValue(texts.map(shape => shape.FontSize ?? DEFAULT_FONT_SIZE))
    const strokeWidth = commonValue(selectedShapes.map(shape => shape.StrokeWidth ?? DEFAULT_STROKE_WIDTH))
    const strokeStyle = commonValue(selectedShapes.map(shape => shape.StrokeStyle ?? 'solid'))
    content = (
      <>
        {one != null
          ? <Header icon={kinds[one.Type].icon} name={one.Text?.trim() || kinds[one.Type].label} type={one.Text?.trim() ? kinds[one.Type].label : undefined} />
          : <Header text={String(selectedShapes.length)} name={t('n shapes', { count: selectedShapes.length })} />}
        <Section label={t('appearance')} />
        <Item icon="border_color" label={lineNames.color} submenu open={submenu?.key === 'stroke'} onOpen={openSubmenu('stroke')} />
        {palette('stroke', theme.CustomContourColorPicklist, (color) => { change(selectedShapes, shape => ({ ...shape, StrokeColor: color })) }, { noReset: true, noneLabel: t('no outline') })}
        <Item icon="line_style" label={lineNames.type} submenu open={submenu?.key === 'line'} onOpen={openSubmenu('line')} />
        {submenu?.key === 'line' &&
          <Submenu anchor={submenu.anchor} onClose={() => { setSubmenu(undefined) }}>
            <div className="m:w-44">
              <Section label={t('line width')} />
              {STROKE_WIDTHS.map(width => (
                <Item key={width} picture={<StrokePicture width={width} style="solid" />} label={width + ' px'} checked={strokeWidth === width}
                  onClick={run(() => { change(selectedShapes, shape => ({ ...shape, StrokeWidth: width })) })} />
              ))}
              <Section label={t('line style')} />
              {STROKE_STYLES.map(style => (
                <Item key={style} picture={<StrokePicture width={2} style={style} />} label={t(style)} checked={strokeStyle === style}
                  onClick={run(() => { change(selectedShapes, shape => ({ ...shape, StrokeStyle: style })) })} />
              ))}
            </div>
          </Submenu>}
        {filled.length > 0 &&
          <Item icon="format_color_fill" label={t('fill color')} submenu open={submenu?.key === 'fill'} onOpen={openSubmenu('fill')} />}
        {palette('fill', theme.CustomContourColorPicklist, (color) => { change(filled, shape => ({ ...shape, FillColor: color })) }, { noReset: true, noneLabel: t('no fill') })}
        {texts.length > 0 && <>
          <Item icon="format_color_text" label={t('font color')} submenu open={submenu?.key === 'font'} onOpen={openSubmenu('font')} />
          {palette('font', theme.CustomContourColorPicklist, (color) => { change(texts, shape => ({ ...shape, FontColor: color })) }, { kind: 'text', noReset: true })}
          <Item icon="format_size" label={t('font size')} submenu open={submenu?.key === 'size'} onOpen={openSubmenu('size')} />
          {submenu?.key === 'size' &&
            <Submenu anchor={submenu.anchor} onClose={() => { setSubmenu(undefined) }}>
              <div className="m:w-28">
                {FONT_SIZES.map(size => (
                  <Item key={size} label={String(size)} checked={fontSize === size}
                    onClick={run(() => { change(texts, shape => fitText({ ...shape, FontSize: size })) })} />
                ))}
              </div>
            </Submenu>}
        </>}
        {edit}
      </>
    )
  } else {
    const entityTypes = config.Domain.EntityTypes.filter(e => e.Internal !== true)
    content = (
      <>
        {canCreate && chartPosition != null && entityTypes.length > 0 && <>
          <Section label={t('create here')} />
          {entityTypes.map(type => {
            const view = viewService.getView(type.TypeId, type.GlobalType)
            return (
              <Item key={type.TypeId} icon={view.Icon} iconColor={view.Color} label={type.Name} title={type.Description}
                onClick={run(() => { requestEntity({ typeId: type.TypeId, position: chartPosition }) })} />
            )
          })}
          <Separator />
        </>}
        <Item icon="content_paste" label={t('paste')} hint={control('V')} onClick={run(() => props.paste?.())} />
        <Separator />
        <Item icon="select_all" label={t('select everything')} onClick={run(() => { setSelected([...Object.keys(entities), ...Object.keys(links)]) })} />
        {(config.Menu?.Start?.ViewAll ?? true) &&
          <Item icon="center_focus_strong" label={t('show all')} onClick={run(() => { network?.fit() })} />}
      </>
    )
  }

  return (
    <div className="m:fixed m:inset-0 m:z-40" onClick={hide} onContextMenu={hide}>
      <div ref={menu} role="menu" aria-label={t('menu')} onKeyDown={onKeyDown} onClick={(e) => { e.stopPropagation() }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
        style={{ left: place?.left ?? position.x, top: place?.top ?? position.y, visibility: place == null ? 'hidden' : undefined }}
        className="m:absolute m:w-[264px] m:max-h-[calc(100vh-16px)] m:overflow-y-auto m:bg-white m:border m:border-gray-300 m:rounded-lg m:shadow-[0_10px_28px_rgba(28,36,48,0.18),0_2px_6px_rgba(28,36,48,0.08)] m:p-1 m:flex m:flex-col">
        {content}
      </div>
    </div>
  )
}
