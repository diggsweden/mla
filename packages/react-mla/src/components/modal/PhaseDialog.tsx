// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { useTranslation } from 'react-i18next'
import type { IPhaseEvent } from '../../interfaces/data-models'
import useMainStore from '../../store/main-store'
import viewService from '../../services/viewService'
import { generateUUID } from '../../utils/utils'
import { phaseStyle } from '../../utils/color'
import ColorPalette from '../common/ColorPalette'
import Icon from '../common/Icon'
import Modal from '../common/Modal'
import DateField from '../common/DateField'

interface Props {
  onClose: () => void
  focusId?: string
}

const inputClass = 'm:w-full m:bg-white m:border m:border-gray-300 m:text-gray-900 m:rounded m:focus:ring-blue-500 m:focus:border-blue-500 m:px-2 m:py-1 m:text-[14px]'
const columns = 'm:grid m:grid-cols-[32px_minmax(0,1fr)_150px_150px_32px] m:gap-2'

function dateOf (value: string): DateTime | undefined {
  const date = DateTime.fromISO(value)
  return value !== '' && date.isValid ? date.startOf('day') : undefined
}

const byDate = (a: IPhaseEvent, b: IPhaseEvent) => a.Date.toMillis() - b.Date.toMillis()
const colors = (color?: string) => (color != null ? phaseStyle(color) : { background: viewService.getTheme().Primary, color: '#ffffff' })

// A phase lasts until the next one starts, and the last one until the end of the chart
interface Span { phase: IPhaseEvent, end?: DateTime, days: number }
function spans (phases: IPhaseEvent[], end: DateTime): Span[] {
  const sorted = [...phases].sort(byDate)
  return sorted.map((phase, i) => {
    const next = sorted[i + 1]?.Date ?? end
    return { phase, end: sorted[i + 1] != null ? next : undefined, days: Math.round(next.startOf('day').diff(phase.Date.startOf('day'), 'days').days) }
  })
}

// The phases as blocks in their colors, as long as they last. The last one lasts to the end of the chart, which can be far away,
// so it is drawn no longer than the longest of the others and fades out
function TimeStrip (props: { spans: Span[], end: DateTime }) {
  const { t, i18n } = useTranslation()
  const day = (d: DateTime) => d.setLocale(i18n.language).toLocaleString({ day: 'numeric', month: 'short' })
  const longest = Math.max(1, ...props.spans.slice(0, -1).map(s => s.days))
  return (
    <div aria-hidden="true" className="m:flex m:flex-col m:gap-1">
      <div className="m:flex m:h-7 m:gap-0.5 m:rounded m:overflow-hidden m:bg-gray-100">
        {props.spans.length === 0 && <span className="m:flex-1 m:flex m:items-center m:justify-center m:text-[12px] m:text-gray-500">{t('phases shown here')}</span>}
        {props.spans.map((s, i) => {
          const last = i === props.spans.length - 1
          const style = colors(s.phase.Color)
          return (
            <span key={s.phase.Id} title={s.phase.Description} className="m:flex m:items-center m:px-2 m:text-[12px] m:font-semibold m:whitespace-nowrap m:overflow-hidden m:min-w-1"
              style={{
                ...style,
                flexGrow: Math.max(last ? Math.min(s.days, longest) : s.days, 0.2),
                flexBasis: 0,
                maskImage: last ? 'linear-gradient(to right, black 60%, transparent)' : undefined
              }}>
              {s.phase.Description}
            </span>
          )
        })}
      </div>
      {props.spans.length > 0 && <div className="m:flex m:justify-between m:text-[11px] m:text-gray-500">
        <span>{day(props.spans[0].phase.Date)}</span><span>… {day(props.end)}</span>
      </div>}
    </div>
  )
}

// Nothing is changed in the chart until the dialog is saved
function PhaseDialog (props: Props) {
  const { t, i18n } = useTranslation()
  const stored = useMainStore((s) => s.phaseEvents)
  const minDate = useMainStore((s) => s.minDate)
  const maxDate = useMainStore((s) => s.maxDate)
  const setPhase = useMainStore((s) => s.setPhaseEvent)
  const removePhase = useMainStore((s) => s.removePhaseEvent)

  const [phases, setPhases] = useState<IPhaseEvent[]>(() => [...stored].sort(byDate))
  const [removed, setRemoved] = useState<string[]>([])
  const [colorFor, setColorFor] = useState<string>()
  const [focus, setFocus] = useState(props.focusId)
  // A new phase that has not been named yet is left out, and is not wrong until its name has been left empty
  const [touched, setTouched] = useState<string[]>([])
  const untouched = (p: IPhaseEvent) => p.Description.trim() === '' && !touched.includes(p.Id) && !stored.some(x => x.Id === p.Id)

  const kept = phases.filter(p => !removed.includes(p.Id) && !untouched(p))
  const last = [...kept].sort(byDate).at(-1)
  const end = last != null && maxDate <= last.Date ? last.Date.plus({ days: 1 }) : maxDate
  const lasting = spans(kept, end)
  const sameDay = (p: IPhaseEvent) => kept.some(x => x.Id !== p.Id && x.Date.hasSame(p.Date, 'day'))
  const valid = kept.every(p => p.Description.trim() !== '') && !kept.some(sameDay)

  const day = (d: DateTime) => d.setLocale(i18n.language).toLocaleString({ day: 'numeric', month: 'short' })
  function lasts (s?: Span): string {
    if (s == null || s.days <= 0) return '—'
    if (s.end == null) return `${day(s.phase.Date)} – ${t('to the end')}`
    const until = s.end.minus({ days: 1 })
    return (s.days === 1 ? day(s.phase.Date) : `${day(s.phase.Date)} – ${day(until)}`) + ' · ' + t('n days', { count: s.days })
  }

  const update = (id: string, patch: Partial<IPhaseEvent>) => {
    setPhases(list => list.map(p => (p.Id === id ? { ...p, ...patch } : p)))
  }

  // The day after the last phase, or the first day of the chart
  const add = () => {
    const id = generateUUID()
    const date = last != null ? last.Date.plus({ days: 1 }) : minDate.startOf('day')
    setPhases(list => [...list, { Id: id, Description: '', Date: date }])
    setFocus(id)
  }

  const save = () => {
    stored.filter(p => !kept.some(x => x.Id === p.Id)).forEach(p => { removePhase(p) })
    kept.forEach(p => {
      const phase = { ...p, Description: p.Description.trim() }
      const before = stored.find(x => x.Id === p.Id)
      if (before == null || before.Description !== phase.Description || before.Color !== phase.Color || !before.Date.equals(phase.Date)) {
        setPhase(phase)
      }
    })
    props.onClose()
  }

  // The palette closes when something else is clicked, or with Escape
  const palette = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (colorFor == null) return
    const close = (e: Event) => {
      // The button of the palette closes it itself
      const onButton = (e.target as Element | null)?.closest?.('[aria-expanded="true"]') != null
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !onButton && !palette.current?.contains(e.target as Node)) {
        // Escape would otherwise close the whole dialog too
        e.preventDefault()
        e.stopPropagation()
        setColorFor(undefined)
      }
    }
    document.addEventListener('pointerdown', close, true)
    document.addEventListener('keydown', close, true)
    return () => {
      document.removeEventListener('pointerdown', close, true)
      document.removeEventListener('keydown', close, true)
    }
  }, [colorFor])

  const label = 'm:text-[12px] m:font-semibold m:text-gray-600'

  return (
    <Modal mode="save" show={true} title={t('phases')} valid={valid} onNegative={props.onClose} onPositive={save}
      footerNote={<span className={'m:text-[13px] ' + (valid ? 'm:text-gray-600' : 'm:text-red-700')}>{valid ? t('phase lasts until next') : t('correct to save')}</span>}>
      <div className="m:flex m:flex-col m:gap-3 m:text-left m:p-6">
        <TimeStrip spans={lasting} end={end} />

        <section aria-label={t('phases')} className="m:relative m:flex m:flex-col m:gap-2">
          <div className={columns + ' ' + label}>
            <span>{t('color')}</span><span>{t('phase name')}</span><span>{t('starts')}</span><span>{t('phase lasts')}</span><span />
          </div>
          {kept.length === 0 && <p className="m:text-[14px] m:text-gray-600">{t('no phases yet')}</p>}
          {phases.map(p => {
            if (removed.includes(p.Id)) {
              return (
                <div key={p.Id} role="status" className="m:flex m:items-center m:gap-3 m:rounded m:bg-gray-50 m:px-3 m:py-2 m:text-[13px] m:text-gray-600">
                  <span className="m:flex-1">{t('phase removed', { name: p.Description || t('phase name') })}</span>
                  <button type="button" onClick={() => { setRemoved(list => list.filter(x => x !== p.Id)) }}
                    className="m:font-semibold m:text-primary m:hover:underline m:cursor-pointer">{t('undo')}</button>
                </div>
              )
            }
            const noName = p.Description.trim() === '' && !untouched(p)
            const clash = sameDay(p)
            return (
              <div key={p.Id} className={columns + ' m:items-start'}>
                <button type="button" aria-label={t('color of', { name: p.Description })} title={t('color of', { name: p.Description })} aria-expanded={colorFor === p.Id}
                  onClick={() => { setColorFor(colorFor === p.Id ? undefined : p.Id) }}
                  className={'m:w-8 m:h-8 m:flex m:items-center m:justify-center m:rounded m:cursor-pointer ' + (colorFor === p.Id ? 'm:bg-blue-50 m:outline-2 m:outline-primary' : 'm:hover:bg-gray-100')}>
                  <span className="m:w-[18px] m:h-[18px] m:rounded-full"
                    style={{ background: p.Color ?? viewService.getTheme().Primary, boxShadow: p.Color != null ? 'inset 0 0 0 1px rgba(0,0,0,.12)' : '0 0 0 2px #fff, 0 0 0 3px #c5ccd6' }} />
                </button>
                <div className="m:flex m:flex-col m:gap-1">
                  <input type="text" value={p.Description} autoFocus={p.Id === focus} aria-label={t('phase name')} placeholder={t('phase name')}
                    aria-invalid={noName} aria-describedby={noName ? p.Id + '-name' : undefined}
                    onChange={(e) => { update(p.Id, { Description: e.target.value }) }}
                    onBlur={() => { if (!touched.includes(p.Id)) setTouched(list => [...list, p.Id]) }}
                    className={inputClass + (noName ? ' m:border-red-500!' : '')} />
                  {noName && <span id={p.Id + '-name'} className="m:text-[12px] m:text-red-700">{t('phase needs name')}</span>}
                </div>
                {/* Sorted when the field is left, so that the row does not jump while the date is written */}
                <div className="m:flex m:flex-col m:gap-1" onBlur={() => { setPhases(list => [...list].sort(byDate)) }}>
                  <DateField name={t('starts') + ', ' + p.Description} label={false} required value={p.Date.toISODate() ?? ''}
                    describedBy={clash ? p.Id + '-date' : undefined}
                    onChange={(value) => { const d = dateOf(value); if (d) update(p.Id, { Date: d }) }}
                    className={inputClass + (clash ? ' m:border-amber-600!' : '')} />
                  {clash && <span id={p.Id + '-date'} className="m:text-[12px] m:text-amber-800">{t('same day as another phase')}</span>}
                </div>
                <span className="m:h-8 m:flex m:items-center m:text-[13px] m:text-gray-600 m:tabular-nums">{lasts(lasting.find(s => s.phase.Id === p.Id))}</span>
                <button type="button" aria-label={t('delete phase', { name: p.Description })} title={t('delete')}
                  onClick={() => { setRemoved(list => [...list, p.Id]) }}
                  className="m:w-8 m:h-8 m:flex m:items-center m:justify-center m:rounded m:text-gray-600 m:hover:bg-red-50 m:hover:text-red-700 m:cursor-pointer">
                  <Icon name="delete" className="m:h-5" />
                </button>
                {/* Over the rows, so that they do not move when it opens */}
                {colorFor === p.Id && <div ref={palette} role="group" aria-label={t('color of', { name: p.Description })}
                  className="m:relative m:col-span-full m:h-0 m:z-10">
                  <div className="m:absolute m:left-0 m:-top-1 m:w-fit m:border m:border-gray-300 m:rounded-lg m:bg-white m:shadow-lg m:p-1">
                    <ColorPalette kind="shape" colors={viewService.getTheme().CustomContourColorPicklist} onSelect={(c) => { update(p.Id, { Color: c }); setColorFor(undefined) }} />
                  </div>
                </div>}
              </div>
            )
          })}
          <button type="button" onClick={add}
            className="m:self-start m:flex m:items-center m:gap-1.5 m:mt-1 m:pl-1.5 m:pr-3 m:py-1.5 m:rounded m:border m:border-dashed m:border-gray-400 m:text-[13px] m:font-medium m:text-primary m:hover:bg-blue-50 m:cursor-pointer">
            <Icon name="add" className="m:h-4 m:w-4" />{t('add phase')}
          </button>
        </section>
      </div>
    </Modal>
  )
}

export default PhaseDialog
