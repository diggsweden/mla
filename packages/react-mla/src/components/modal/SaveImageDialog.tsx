// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Network } from 'vis-network'
import useMainStore from '../../store/main-store'
import configService from '../../services/configurationService'
import queryService from '../../services/queryService'
import { getContextValue } from '../../utils/context'
import { blobToBase64 } from '../../utils/utils'
import { type ImageOptions, type Rect, chartBounds, imageSize, renderChart, selectedBounds, toPngBlob, visibleBounds } from '../../utils/chart-image'
import Modal from '../common/Modal'
import Icon from '../common/Icon'
import { sectionLabel } from './CreateDialog'

type Area = 'all' | 'visible' | 'selected' | 'own'
type Size = 'normal' | 'high' | 'very high'

// Pixels in the picture per unit of the chart, where an entity is 80 units wide
const FACTORS: Record<Size, number> = { normal: 1, high: 2, 'very high': 4 }
// The room around the chart in the stage, so that the frame and its handles are always seen
const PADDING = 28
const MIN_CROP = 40
const MIN_ZOOM = 0.25
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25
const SETTINGS_KEY = 'mla.picture'

interface Settings { size: Size, include: ImageOptions }
const DEFAULTS: Settings = { size: 'high', include: { edgeLabels: true, shapes: true, selection: false, background: true } }

// The size and what to include are kept for the next picture
function readSettings (): Settings {
  try {
    const stored = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>
    const size = stored.size != null && stored.size in FACTORS ? stored.size : DEFAULTS.size
    return { size, include: { ...DEFAULTS.include, ...stored.include } }
  } catch {
    return DEFAULTS
  }
}

const shift = (rect: Rect, dx: number, dy: number): Rect => ({ left: rect.left + dx, top: rect.top + dy, right: rect.right + dx, bottom: rect.bottom + dy })

function clamp (rect: Rect, region: Rect): Rect {
  const width = Math.min(rect.right - rect.left, region.right - region.left)
  const height = Math.min(rect.bottom - rect.top, region.bottom - region.top)
  const left = Math.min(Math.max(rect.left, region.left), region.right - width)
  const top = Math.min(Math.max(rect.top, region.top), region.bottom - height)
  return { left, top, right: left + width, bottom: top + height }
}

function intersect (a: Rect, b: Rect): Rect | undefined {
  const r = { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) }
  return r.right - r.left > MIN_CROP && r.bottom - r.top > MIN_CROP ? r : undefined
}

type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const HANDLES: Array<{ handle: Handle, x: number, y: number, cursor: string }> = [
  { handle: 'nw', x: 0, y: 0, cursor: 'nwse-resize' }, { handle: 'n', x: 0.5, y: 0, cursor: 'ns-resize' }, { handle: 'ne', x: 1, y: 0, cursor: 'nesw-resize' },
  { handle: 'w', x: 0, y: 0.5, cursor: 'ew-resize' }, { handle: 'e', x: 1, y: 0.5, cursor: 'ew-resize' },
  { handle: 'sw', x: 0, y: 1, cursor: 'nesw-resize' }, { handle: 's', x: 0.5, y: 1, cursor: 'ns-resize' }, { handle: 'se', x: 1, y: 1, cursor: 'nwse-resize' }
]

function resize (start: Rect, handle: Handle, dx: number, dy: number, region: Rect): Rect {
  if (handle === 'move') {
    return clamp(shift(start, dx, dy), region)
  }
  const r = { ...start }
  if (handle.includes('w')) r.left = Math.min(Math.max(region.left, start.left + dx), start.right - MIN_CROP)
  if (handle.includes('e')) r.right = Math.max(Math.min(region.right, start.right + dx), start.left + MIN_CROP)
  if (handle.includes('n')) r.top = Math.min(Math.max(region.top, start.top + dy), start.bottom - MIN_CROP)
  if (handle.includes('s')) r.bottom = Math.max(Math.min(region.bottom, start.bottom + dy), start.top + MIN_CROP)
  return r
}

const CHECKERS = 'conic-gradient(#e6e9ee 25%, #ffffff 0 50%, #e6e9ee 0 75%, #ffffff 0) 0 0 / 16px 16px'
const THIRDS = 'linear-gradient(to right, transparent calc(33.33% - 0.5px), rgba(255,255,255,.7) calc(33.33% - 0.5px), rgba(255,255,255,.7) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,.7) calc(66.66% - 0.5px), rgba(255,255,255,.7) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)), ' +
  'linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgba(255,255,255,.7) calc(33.33% - 0.5px), rgba(255,255,255,.7) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,.7) calc(66.66% - 0.5px), rgba(255,255,255,.7) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px))'

interface Point { x: number, y: number }

interface StageProps {
  network: Network
  include: ImageOptions
  // The whole chart, and the middle of what is shown
  limits: Rect
  center: Point
  crop: Rect
  zoom: number
  onChange: (crop: Rect) => void
  // The chart is moved under the frame, which stays where it is on the screen and so takes another part of the chart
  onPan: (center: Point, crop: Rect) => void
  onZoom: (zoom: number) => void
  onFit: () => void
  onReset: () => void
}

const union = (a: Rect, b: Rect): Rect => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) })

// The chart on a grey stage that fills its place. The left button moves the frame, the right button moves the chart under it
function Stage (props: StageProps) {
  const { t } = useTranslation()
  const { limits, crop } = props
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const element = stage.current
    if (element == null) return
    const observer = new ResizeObserver(([entry]) => { setSize({ width: entry.contentRect.width, height: entry.contentRect.height }) })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [])

  // At 1 the whole chart fits with room around it
  const inner = { width: Math.max(0, size.width - 2 * PADDING), height: Math.max(0, size.height - 2 * PADDING) }
  const unit = Math.min(inner.width / (limits.right - limits.left), inner.height / (limits.bottom - limits.top)) * props.zoom
  const { x, y } = props.center
  const view = useMemo<Rect>(() => {
    const halfWidth = unit > 0 ? size.width / unit / 2 : 0
    const halfHeight = unit > 0 ? size.height / unit / 2 : 0
    return { left: x - halfWidth, top: y - halfHeight, right: x + halfWidth, bottom: y + halfHeight }
  }, [unit, size.width, size.height, x, y])
  const toStage = (rect: Rect) => ({ left: (rect.left - view.left) * unit, top: (rect.top - view.top) * unit, width: (rect.right - rect.left) * unit, height: (rect.bottom - rect.top) * unit })
  const box = toStage(crop)
  const paper = toStage(limits)

  // Only the part of the chart that is seen is drawn, at most once a frame as it follows the pointer
  const shown = useMemo(() => {
    const r = { left: Math.max(view.left, limits.left), top: Math.max(view.top, limits.top), right: Math.min(view.right, limits.right), bottom: Math.min(view.bottom, limits.bottom) }
    return r.right > r.left && r.bottom > r.top ? r : undefined
  }, [view, limits])
  const [picture, setPicture] = useState<{ url: string, area: Rect }>()
  useEffect(() => {
    if (unit <= 0 || shown == null) return
    const frame = requestAnimationFrame(() => {
      const canvas = renderChart(props.network, shown, (shown.right - shown.left) * unit * (window.devicePixelRatio || 1), props.include)
      setPicture({ url: canvas.toDataURL('image/png'), area: shown })
    })
    return () => { cancelAnimationFrame(frame) }
  }, [props.network, props.include, shown, unit])

  const drag = useRef<{ handle: Handle | 'pan', x: number, y: number, crop: Rect, center: Point } | undefined>(undefined)
  function startDrag (e: PointerEvent<HTMLDivElement>, handle: Handle) {
    if (e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    e.stopPropagation()
    stage.current?.setPointerCapture(e.pointerId)
    drag.current = { handle: e.button === 2 ? 'pan' : handle, x: e.clientX, y: e.clientY, crop, center: props.center }
  }
  function pan (start: Point, startCrop: Rect, dx: number, dy: number) {
    // The chart stays at least partly in view
    const center = { x: Math.min(Math.max(start.x + dx, limits.left), limits.right), y: Math.min(Math.max(start.y + dy, limits.top), limits.bottom) }
    props.onPan(center, shift(startCrop, center.x - start.x, center.y - start.y))
  }
  function onPointerMove (e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (d == null || unit <= 0) return
    const dx = (e.clientX - d.x) / unit
    const dy = (e.clientY - d.y) / unit
    if (d.handle === 'pan') {
      pan(d.center, d.crop, -dx, -dy)
    } else {
      // Within what is seen, or where the frame already was
      props.onChange(resize(d.crop, d.handle, dx, dy, union(view, d.crop)))
    }
  }
  function onKeyDown (e: KeyboardEvent<HTMLDivElement>) {
    const step = (e.shiftKey ? 50 : 10) / Math.max(unit, 0.01)
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = moves[e.key]
    if (move != null) {
      e.preventDefault()
      props.onChange(resize(crop, 'move', move[0], move[1], union(view, crop)))
    }
  }

  // Scrolling moves the chart as the right button does. React listens passively, so the dialog would scroll too
  const latest = useRef({ unit, center: props.center, crop, pan })
  useEffect(() => {
    latest.current = { unit, center: props.center, crop, pan }
  })
  useEffect(() => {
    const element = stage.current
    if (element == null) return
    const onWheel = (e: WheelEvent) => {
      const l = latest.current
      if (l.unit <= 0) return
      e.preventDefault()
      l.pan(l.center, l.crop, e.deltaX / l.unit, e.deltaY / l.unit)
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => { element.removeEventListener('wheel', onWheel) }
  }, [])

  const tool = 'm:h-8 m:min-w-8 m:inline-flex m:items-center m:justify-center m:gap-1 m:text-primary m:enabled:hover:bg-blue-50 m:disabled:opacity-40 m:cursor-pointer m:disabled:cursor-default'
  return (
    <div ref={stage} title={t('stage help')}
      className="m:relative m:flex-1 m:min-h-[240px] m:rounded-md m:border m:border-gray-300 m:bg-gray-200 m:overflow-hidden m:select-none m:cursor-move"
      onPointerDown={(e) => { startDrag(e, 'move') }} onPointerMove={onPointerMove} onPointerUp={() => { drag.current = undefined }}
      onContextMenu={(e) => { e.preventDefault() }} onDoubleClick={props.onReset}>
      <div className="m:absolute m:overflow-hidden m:shadow-sm" style={{ ...paper, background: props.include.background ? '#ffffff' : CHECKERS }}>
        {picture != null && <img src={picture.url} alt="" draggable={false} className="m:absolute m:max-w-none" style={{
          left: (picture.area.left - limits.left) * unit,
          top: (picture.area.top - limits.top) * unit,
          width: (picture.area.right - picture.area.left) * unit,
          height: (picture.area.bottom - picture.area.top) * unit
        }} />}
      </div>
      <svg className="m:absolute m:inset-0 m:pointer-events-none" width={size.width} height={size.height} aria-hidden="true">
        <path fillRule="evenodd" fill="rgba(28,36,48,.42)"
          d={`M0 0H${size.width}V${size.height}H0Z M${box.left} ${box.top}V${box.top + box.height}H${box.left + box.width}V${box.top}Z`} />
      </svg>
      <div role="slider" tabIndex={0} aria-label={t('crop frame')} aria-valuetext={`${Math.round(crop.right - crop.left)} × ${Math.round(crop.bottom - crop.top)}`}
        title={t('crop keys')} onKeyDown={onKeyDown}
        className="m:absolute m:border-2 m:border-white m:outline m:outline-1 m:outline-primary m:focus-visible:outline-2"
        style={box}>
        <div className="m:absolute m:inset-0 m:pointer-events-none" style={{ backgroundImage: THIRDS }} />
        {HANDLES.map(h => (
          <div key={h.handle} onPointerDown={(e) => { startDrag(e, h.handle) }}
            className="m:absolute m:w-3 m:h-3 m:-ml-1.5 m:-mt-1.5 m:rounded-[2px] m:bg-white m:border m:border-primary"
            style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%`, cursor: h.cursor }} />
        ))}
      </div>
      <div className="m:absolute m:right-3 m:bottom-3 m:flex m:items-center m:rounded-md m:bg-white m:shadow-md m:text-[12.5px] m:overflow-hidden m:cursor-default"
        onPointerDown={(e) => { e.stopPropagation() }} onDoubleClick={(e) => { e.stopPropagation() }}>
        <button type="button" aria-label={t('zoom out')} title={t('zoom out')} disabled={props.zoom <= MIN_ZOOM} onClick={() => { props.onZoom(props.zoom - ZOOM_STEP) }} className={tool}>
          <Icon name="remove" className="m:w-4 m:h-4" />
        </button>
        <span className="m:min-w-12 m:text-center m:tabular-nums" aria-live="polite">{Math.round(props.zoom * 100)} %</span>
        <button type="button" aria-label={t('zoom in')} title={t('zoom in')} disabled={props.zoom >= MAX_ZOOM} onClick={() => { props.onZoom(props.zoom + ZOOM_STEP) }} className={tool}>
          <Icon name="add" className="m:w-4 m:h-4" />
        </button>
        <span className="m:w-px m:self-stretch m:bg-gray-200" />
        <button type="button" title={t('fit chart help')} onClick={props.onFit} className={tool + ' m:px-2.5'}>
          <Icon name="fit_screen" className="m:w-4 m:h-4" />{t('fit chart')}
        </button>
      </div>
    </div>
  )
}

function formatBytes (bytes: number, language: string): string {
  return bytes < 1e6
    ? `${Math.max(1, Math.round(bytes / 1e3)).toLocaleString(language)} kB`
    : `${(bytes / 1e6).toLocaleString(language, { maximumFractionDigits: 1 })} MB`
}

interface Props {
  onClose: () => void
}

// Saves a picture of the chart, on the computer or with the service of the configuration, which the user does not need to know
function SaveImageDialog (props: Props) {
  const { t, i18n } = useTranslation()
  const network = useMainStore((state) => state.network)
  const shapes = useMainStore((state) => state.shapes)
  const selectedIds = useMainStore((state) => state.selectedIds)
  const context = useMainStore((state) => state.context)

  // The chart as it was when the dialog was opened
  const [bounds] = useState(() => (network != null ? chartBounds(network, shapes) : undefined))
  const presets = useMemo(() => {
    if (network == null || bounds == null) return {}
    return {
      all: bounds,
      visible: intersect(visibleBounds(network), bounds),
      selected: selectedIds.length > 0 ? selectedBounds(network, selectedIds) : undefined
    }
  }, [network, bounds, selectedIds])

  const [settings, setSettings] = useState(readSettings)
  const [area, setArea] = useState<Area>('all')
  const [crop, setCrop] = useState<Rect | undefined>(bounds)
  const [zoom, setZoom] = useState(1)
  const [center, setCenter] = useState<Point>(() => (bounds != null ? { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 } : { x: 0, y: 0 }))
  const [filename, setFilename] = useState(() => (getContextValue(context, 'filename') ?? t('default_image')).replace(/\.[^.]+$/, ''))
  const [status, setStatus] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [bytes, setBytes] = useState<number>()
  const [busy, setBusy] = useState(false)

  // The focus goes back to the chart, as the menu the dialog was opened from is gone. The dialog of the browser gives
  // the focus back when it is closed, so this is done after it
  function close () {
    const frame = (network as unknown as { canvas?: { frame?: HTMLElement } } | undefined)?.canvas?.frame
    props.onClose()
    window.setTimeout(() => { frame?.focus() }, 0)
  }

  useEffect(() => {
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch { /* only kept until the page is closed */ }
  }, [settings])

  const size = crop != null ? imageSize(crop, FACTORS[settings.size]) : undefined
  const pixels = (s: { width: number, height: number }) => `${s.width.toLocaleString(i18n.language)} × ${s.height.toLocaleString(i18n.language)}`

  // The size of the file, once the frame and the choices have been left alone for a moment
  const width = size?.width
  useEffect(() => {
    if (network == null || crop == null || width == null) return
    let current = true
    const timer = window.setTimeout(() => {
      void toPngBlob(renderChart(network, crop, width, settings.include)).then(blob => { if (current) setBytes(blob.size) })
    }, 500)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [network, crop, width, settings.include])

  function choose (choice: Area) {
    const rect = choice === 'own' ? crop : presets[choice]
    if (rect != null) {
      setArea(choice)
      setCrop(rect)
      if (zoom > 1) setCenter(middle(rect))
    }
  }

  const middle = (rect: Rect): Point => ({ x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 })

  // Zooms around the middle of the frame, which keeps its size and place on the screen and so takes a smaller or larger part of the chart.
  // To fit is to show the whole chart in the middle at 100 %
  function zoomTo (next: number, fit = false) {
    if (bounds == null) return
    const level = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next / ZOOM_STEP) * ZOOM_STEP))
    if (level === zoom && !fit) return
    const ratio = zoom / level
    const around = middle(crop ?? bounds)
    if (crop != null && ratio !== 1) {
      const scale = (value: number, origin: number) => origin + (value - origin) * ratio
      setCrop({ left: scale(crop.left, around.x), top: scale(crop.top, around.y), right: scale(crop.right, around.x), bottom: scale(crop.bottom, around.y) })
      setArea('own')
    }
    setZoom(level)
    setCenter(fit ? middle(bounds) : { x: around.x + (center.x - around.x) * ratio, y: around.y + (center.y - around.y) * ratio })
  }

  // The whole chart, as when the dialog was opened
  function reset () {
    if (bounds == null) return
    setZoom(1)
    setCenter(middle(bounds))
    setArea('all')
    setCrop(bounds)
  }

  function include (key: keyof ImageOptions, value: boolean) {
    setSettings(s => ({ ...s, include: { ...s.include, [key]: value } }))
  }

  async function picture (): Promise<Blob | undefined> {
    if (network == null || crop == null || size == null) return undefined
    return await toPngBlob(renderChart(network, crop, size.width, settings.include))
  }

  async function save () {
    const blob = await picture()
    if (blob == null || busy) return
    const name = (filename.trim() || t('default_image').replace(/\.[^.]+$/, '')) + '.png'
    if (configService.getConfiguration().SaveImage === 'file') {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.download = name
      link.href = url
      link.click()
      window.setTimeout(() => { URL.revokeObjectURL(url) }, 0)
      close()
      return
    }
    setBusy(true)
    setStatus(undefined)
    const saved = await queryService.saveImage(await blobToBase64(blob), name).catch(() => false)
    setBusy(false)
    if (saved) {
      close()
    } else {
      setStatus(t('save failed'))
    }
  }

  async function copy () {
    try {
      const blob = picture().then(b => b ?? Promise.reject(new Error('No picture')))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setStatus(undefined)
      setCopied(true)
      window.setTimeout(() => { setCopied(false) }, 2000)
    } catch {
      setStatus(t('copy failed'))
    }
  }

  const choices: Array<{ value: Exclude<Area, 'own'>, label: string, icon: string, disabled?: string }> = [
    { value: 'all', label: t('whole chart'), icon: 'fit_screen' },
    { value: 'visible', label: t('visible now'), icon: 'crop_free', disabled: presets.visible == null ? t('nothing to save') : undefined },
    { value: 'selected', label: t('the selected'), icon: 'select_all', disabled: presets.selected == null ? t('select first') : undefined }
  ]
  // The choices are a group of radio buttons, so the arrow keys move between them
  const choiceButtons = useRef<Array<HTMLButtonElement | null>>([])
  function onChoiceKey (e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    e.preventDefault()
    // From the one that has the focus, which is not chosen when the frame has been changed by hand
    const enabled = choices.filter(c => c.disabled == null)
    const focused = choices[choiceButtons.current.findIndex(b => b === e.target)]
    const index = enabled.findIndex(c => c.value === focused?.value)
    const next = enabled[(index + step + enabled.length) % enabled.length]
    choose(next.value)
    choiceButtons.current[choices.indexOf(next)]?.focus()
  }

  const sizes: Array<{ value: Size, label: string }> = [
    { value: 'normal', label: t('size normal') },
    { value: 'high', label: t('size high') },
    { value: 'very high', label: t('size very high') }
  ]
  const checks: Array<{ key: Exclude<keyof ImageOptions, 'background'>, label: string }> = [
    { key: 'edgeLabels', label: t('relation names') },
    { key: 'shapes', label: t('shapes and texts') },
    { key: 'selection', label: t('the selection') }
  ]

  const segment = (on: boolean) => 'm:inline-flex m:items-center m:justify-center m:gap-1.5 m:px-3 m:py-1.5 m:text-[13px] m:cursor-pointer m:disabled:opacity-40 m:disabled:cursor-default ' +
    (on ? 'm:bg-blue-50 m:text-primary' : 'm:bg-white m:enabled:hover:bg-gray-50')
  const footerButton = 'm:text-[14px] m:leading-5 m:min-w-24 m:py-1.5 m:px-3 m:my-2 m:rounded-sm m:border m:inline-flex m:items-center m:justify-center m:gap-1.5 m:font-medium m:disabled:opacity-50 m:cursor-pointer ' +
    (copied ? 'm:border-green-300 m:bg-green-50 m:text-green-800' : 'm:border-gray-300 m:bg-white m:text-primary m:enabled:hover:bg-blue-50')

  return (
    <Modal mode="save" show={true} wide fitScreen title={t('save as picture')} positiveLabel={t('save picture')} valid={crop != null && !busy}
      className="m:max-w-[1320px]"
      onNegative={close} onPositive={() => { void save() }}
      footerNote={<span className="m:text-[13px] m:text-gray-600">
        {size != null ? (bytes != null ? t('picture info', { size: formatBytes(bytes, i18n.language) }) : 'PNG') : t('nothing to save')}
        {status != null && <span role="alert" className="m:ml-3 m:text-red-700">{status}</span>}
      </span>}
      footerActions={<button type="button" disabled={crop == null} onClick={() => { void copy() }} className={footerButton}>
        <Icon name={copied ? 'check' : 'content_copy'} className="m:w-4 m:h-4" />{copied ? t('copied') : t('copy')}
      </button>}>
      <div className="m:flex m:min-h-0 m:text-left m:text-[13px]" style={{ height: 'min(680px, calc(92vh - 140px))' }}>
        <div className="m:flex m:flex-col m:flex-1 m:min-w-0 m:gap-3 m:p-5">
          <div className="m:flex m:items-center m:gap-3 m:flex-wrap">
            <div role="radiogroup" aria-label={t('crop frame')} onKeyDown={onChoiceKey} className="m:inline-flex m:rounded-md m:border m:border-gray-300 m:overflow-hidden">
              {choices.map((c, i) => (
                <button key={c.value} ref={(b) => { choiceButtons.current[i] = b }} type="button" role="radio" aria-checked={area === c.value}
                  tabIndex={area === c.value || (area === 'own' && i === 0) ? 0 : -1} disabled={c.disabled != null} title={c.disabled}
                  onClick={() => { choose(c.value) }} className={segment(area === c.value) + (i > 0 ? ' m:border-l m:border-gray-300' : '')}>
                  <Icon name={c.icon} className="m:w-4 m:h-4" />{c.label}
                </button>
              ))}
            </div>
            {area === 'own' && <span className="m:inline-flex m:items-center m:gap-1 m:rounded-full m:bg-blue-50 m:text-primary m:text-[12.5px] m:px-2.5 m:py-0.5">
              <Icon name="crop" className="m:w-3.5 m:h-3.5" />{t('own crop')}
            </span>}
          </div>
          {network != null && bounds != null && crop != null
            ? <Stage network={network} include={settings.include} limits={bounds} center={center} crop={crop} zoom={zoom}
              onChange={(rect) => { setCrop(rect); setArea('own') }} onZoom={zoomTo} onFit={() => { zoomTo(1, true) }}
              onPan={(point, rect) => { setCenter(point); setCrop(rect); setArea('own') }}
              onReset={reset} />
            : <div className="m:flex-1 m:p-6 m:text-gray-600">{t('nothing to save')}</div>}
          <div className="m:flex m:items-center m:gap-1.5 m:text-[12px] m:text-gray-600">
            <Icon name="info" className="m:w-4 m:h-4 m:shrink-0" />{t('crop help')}
          </div>
        </div>

        <div className="m:flex m:flex-col m:gap-4 m:w-[330px] m:shrink-0 m:p-5 m:border-l m:border-gray-200 m:overflow-y-auto">
          <label className="m:flex m:flex-col m:gap-1">
            <span className="m:text-[12.5px] m:font-semibold">{t('filename')}</span>
            <span className="m:flex m:items-center m:border m:border-gray-300 m:rounded-md m:bg-white m:pr-2 m:focus-within:ring-2 m:focus-within:ring-blue-500">
              <input type="text" value={filename} onChange={(e) => { setFilename(e.target.value) }} className="m:flex-1 m:min-w-0 m:px-2 m:py-1.5 m:text-[14px] m:outline-none m:bg-transparent" />
              <span className="m:text-gray-500 m:text-[12px]">.png</span>
            </span>
          </label>

          <fieldset className="m:flex m:flex-col m:gap-1.5">
            <legend className={sectionLabel + ' m:mb-1.5'}>{t('picture size')}</legend>
            {sizes.map(s => (
              <label key={s.value} className={'m:flex m:items-center m:gap-2.5 m:px-2.5 m:py-2 m:rounded-md m:border m:cursor-pointer ' + (settings.size === s.value ? 'm:border-primary m:bg-blue-50' : 'm:border-gray-300')}>
                <input type="radio" name="picture-size" checked={settings.size === s.value} onChange={() => { setSettings(v => ({ ...v, size: s.value })) }} className="m:accent-primary" />
                <span className="m:flex-1">{s.label}</span>
                <span className="m:text-[12px] m:text-gray-600 m:tabular-nums">{crop != null ? pixels(imageSize(crop, FACTORS[s.value])) : ''}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="m:flex m:flex-col m:gap-1.5">
            <legend className={sectionLabel + ' m:mb-1.5'}>{t('picture background')}</legend>
            <div role="radiogroup" aria-label={t('picture background')} className="m:flex m:rounded-md m:border m:border-gray-300 m:overflow-hidden">
              {[true, false].map(white => (
                <button key={String(white)} type="button" role="radio" aria-checked={settings.include.background === white}
                  onClick={() => { include('background', white) }} className={segment(settings.include.background === white) + ' m:flex-1' + (white ? '' : ' m:border-l m:border-gray-300')}>
                  {white ? t('background white') : t('background transparent')}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="m:flex m:flex-col m:gap-2">
            <legend className={sectionLabel + ' m:mb-1.5'}>{t('include')}</legend>
            {checks.map(c => (
              <label key={c.key} className="m:flex m:items-center m:gap-2 m:cursor-pointer">
                <input type="checkbox" checked={settings.include[c.key]} onChange={(e) => { include(c.key, e.target.checked) }} className="m:w-4 m:h-4 m:accent-primary" />
                {c.label}
              </label>
            ))}
          </fieldset>
        </div>
      </div>
    </Modal>
  )
}

export default SaveImageDialog
