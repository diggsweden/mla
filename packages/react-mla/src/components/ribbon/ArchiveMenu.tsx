// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import useMainStore from '../../store/main-store'
import useSearchStore from '../../store/search-state'
import { blobToBase64, canvasToBlob } from '../../utils/utils'
import { getContextValue, setContextValue } from '../../utils/context'
import queryService from '../../services/queryService'
import Modal from '../common/Modal'
import Icon from '../common/Icon'
import { Item, Section, Separator } from '../common/menu-parts'
import configService from '../../services/configurationService'
import { useTranslation } from 'react-i18next'
import type { Network } from 'vis-network'

const fileApiSupported = Boolean(window.File && window.FileReader && window.FileList && window.Blob)

// vis-network does not type its canvas
function getCanvas (network: Network): HTMLCanvasElement {
  return (network as unknown as { canvas: { frame: { canvas: HTMLCanvasElement } } }).canvas.frame.canvas
}

// The menu Arkiv in the header: open and save the chart, save it as a picture, and the imports of the configuration
function ArchiveMenu () {
  const config = configService.getConfiguration()
  const { t } = useTranslation();

  const save = useMainStore((state) => state.save)
  const open = useMainStore((state) => state.open)
  const setDirty = useMainStore((state) => state.setDirty)
  const context = useMainStore((state) => state.context)
  const setContext = useMainStore((state) => state.setContext)

  const network = useMainStore((state) => state.network)

  const [showSave, setShowSave] = useState(false)
  const [showImageSave, setShowImageSave] = useState(false)
  const [newFilename, setNewFilename] = useState('')
  const [loading, setLoading] = useState(false)

  const filename = getContextValue(context, 'filename')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const setImportTool = useSearchStore(state => state.setImportTool)
  const imports = config.Menu?.Archive?.Import === false ? [] : configService.getImportServices()

  const [show, setShow] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // The first choice has the focus when the menu opens, so that it is used with the keys
  useEffect(() => {
    if (show) {
      menu.current?.querySelector<HTMLElement>('[data-menu-item]:not([aria-disabled])')?.focus({ preventScroll: true })
    }
  }, [show])

  function close () {
    setShow(false)
    button.current?.focus({ preventScroll: true })
  }

  function run (action: () => void) {
    return () => {
      setShow(false)
      action()
    }
  }

  // Up and down between the choices, and Escape closes it
  function onKeyDown (e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])
      const index = items.indexOf(e.target as HTMLElement)
      items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
  }

  function saveRemote (name?: string) {
    if (loading) {
      return
    }
    if (name && name.length > 0) {
      setLoading(true)
      const update = setContextValue(context, 'filename', name)
      setContext(update)

      const json = save()
      const saveAction = async () => {
        const result = await queryService.saveFile(json)
        if (result) {
          setDirty(false)
          closeSave()
        } else {
          window.alert(t('save failed'))
        }
        setLoading(false)
        setNewFilename('')
      }

      void saveAction()
    } else {
      showSaveAs()
    }
  }

  function showSaveAs () {
    setNewFilename(filename ?? '')
    setShowSave(true)
  }

  function showImageSaveAs () {
    setNewFilename('')
    setShowImageSave(true)
  }

  function closeSave () {
    setNewFilename('')
    setShowSave(false)
  }

  function closeImageSave () {
    setNewFilename('')
    setShowImageSave(false)
  }

  function downloadBlob (blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.download = name
    link.href = url

    link.click()
    link.remove()
    setTimeout(() => { URL.revokeObjectURL(url) }, 0)
  }

  function saveAsFile () {
    const json = save()
    const blob = new Blob([json], { type: 'application/json' })

    if (window.showSaveFilePicker != null) {
      const options = {
        suggestedName: t('default_filename'),
        types: [
          {
            description: t('default_description'),
            accept: { 'application/json': ['.json'] }
          } satisfies FilePickerAcceptType
        ]
      }

      const saveAction = async () => {
        try {
          const handle = await window.showSaveFilePicker(options)

          const writable = await handle.createWritable()
          await writable.write(blob)
          await writable.close()
          setDirty(false)
        } catch (error) {
          const err = error as { name?: string, message?: string }
          // Fail silently if the user has simply canceled the dialog.
          if (err.name === 'AbortError') {
            setDirty(true)
            return
          }

          // The picker exists but is not allowed in this context (e.g. cross-origin
          // or sandboxed iframe, or lost user activation). Fall back to a download link.
          if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
            downloadBlob(blob, t('default_filename'))
            return
          }

          console.error(err.name, err.message)
          setDirty(true)
        }
      }

      void saveAction()
    } else {
      downloadBlob(blob, t('default_filename'))
    }
  }

  function saveImage () {
    if (network) {
      const canvas = getCanvas(network)
      fillCanvasBackgroundWithColor(canvas, 'white')
      const url = canvas.toDataURL('image/png')

      const link = document.createElement('a')
      link.download = t('default_image')
      link.href = url

      link.click()
      link.remove()
    }
  }

  function saveImageRemote (name?: string) {
    if (loading) {
      return
    }

    if (network) {
      if (name && name.length > 0) {
        setLoading(true)

        const canvas = getCanvas(network)
        fillCanvasBackgroundWithColor(canvas, 'white')

        const saveAction = async () => {
          const imageBlob = await canvasToBlob(canvas)
          const base64data = await blobToBase64(imageBlob)

          const result = await queryService.saveImage(base64data, name)
          if (result) {
            setDirty(false)
            closeImageSave()
          } else {
            window.alert(t('save failed'))
          }
          setLoading(false)
          setNewFilename('')
        }
        void saveAction()
      } else {
        showImageSaveAs()
      }
    }
  }

  function fillCanvasBackgroundWithColor (canvas: HTMLCanvasElement, color: string) {
    const context = canvas.getContext('2d')
    if (context != null) {
      context.save()
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = color
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.restore()
    }
  }

  function fileChange (event: ChangeEvent<HTMLInputElement>) {
    event.preventDefault()

    if (event.target.files != null && event.target.files.length > 0) {
      const file = event.target.files[0]

      if (file) {
        const reader = new FileReader()
        reader.onload = (e) => {
          const text = e.target?.result as string

          open(text)
        }
        reader.readAsText(file)
      }
    }
  }

  const inputClass = (newFilename.length > 0 ? 'm:border-gray-300 ' : 'm:border-red-500 m:bg-red-200 ') + 'm:p-1 m:mb-3 m:bg-white m:border m:text-gray-900 m:rounded-lg m:focus:ring-blue-500 m:block m:w-full';
  const remoteSave = config.Save != null && config.Save.length > 0 && config.Save !== 'file'
  const saveImageAction = config.SaveImage === 'file' ? saveImage : config.SaveImage != null && config.SaveImage.length > 0 ? () => { saveImageRemote() } : undefined
  const noFile = fileApiSupported ? undefined : t('not supported')
  return <div className="m:relative m:self-center">
    <input
      type="file"
      accept="application/json"
      ref={fileInputRef}
      onChange={event => { fileChange(event) }}
      hidden
    />
    <button ref={button} type="button" aria-haspopup="menu" aria-expanded={show} onClick={() => { setShow(!show) }}
      className={'m:flex m:items-center m:gap-0.5 m:h-8 m:pl-2.5 m:pr-1.5 m:rounded-md m:text-[14px] m:cursor-pointer m:text-white ' + (show ? 'm:bg-white/20' : 'm:hover:bg-white/15')}>
      {t('archive')}
      <Icon name="keyboard_arrow_down" className="m:w-4 m:h-4" />
    </button>
    {show && <div className="m:fixed m:inset-0 m:z-40" onClick={() => { setShow(false) }} onContextMenu={(e) => { e.preventDefault(); setShow(false) }} />}
    {show &&
      <div ref={menu} role="menu" aria-label={t('archive')} onKeyDown={onKeyDown}
        className="m:absolute m:left-0 m:top-full m:mt-1 m:z-50 m:w-56 m:bg-white m:border m:border-gray-300 m:rounded-lg m:shadow-[0_10px_28px_rgba(28,36,48,0.18),0_2px_6px_rgba(28,36,48,0.08)] m:p-1 m:flex m:flex-col m:text-gray-900">
        {config.Open === 'file' &&
          <Item icon="file_open" label={t('open') + '…'} reason={noFile} onClick={() => { setShow(false); fileInputRef.current?.click() }} />}
        {config.Save === 'file' &&
          <Item icon="save" label={t('save')} reason={noFile} onClick={run(saveAsFile)} />}
        {remoteSave && <>
          <Item icon="save" label={t('save')} reason={loading ? t('saving') : undefined} onClick={run(() => { saveRemote(filename) })} />
          {filename && filename.length > 0 &&
            <Item icon="move_to_inbox" label={t('save as') + '…'} reason={loading ? t('saving') : undefined} onClick={run(showSaveAs)} />}
        </>}
        {saveImageAction != null && <>
          <Separator />
          <Item icon="add_a_photo" label={t('save as picture')} onClick={run(saveImageAction)} />
        </>}
        {imports.length > 0 && <>
          <Separator />
          <Section label={t('import')} />
          {imports.map(e => (
            <Item key={e.Id} icon={e.Icon ?? 'upload_file'} label={e.Name} title={e.Description} onClick={run(() => { setImportTool(e.Id) })} />
          ))}
        </>}
      </div>}
    <Modal mode="save" show={showSave} title={t('save as')} onNegative={closeSave} onPositive={() => { saveRemote(newFilename) }}>
      <div className="m:text-start m:px-4 m:py-1">
        <span className="m:mb-1 m:text-sm m:font-medium m:text-gray-900">{t('filename')}</span>
        <input type="text" value={newFilename} onChange={(e) => { setNewFilename(e.target.value) }} className={inputClass}></input>
        {loading && <p>{t('saving')}</p>}
      </div>
    </Modal>

    <Modal mode="save" show={showImageSave} title={t('save image as')}  onNegative={closeImageSave} onPositive={() => { saveImageRemote(newFilename) }}>
      <div className="m:text-start m:px-4 m:py-1">
        <span className="m:mb-1 m:text-sm m:font-medium m:text-gray-900">{t('filename')}</span>
        <input type="text" value={newFilename} onChange={(e) => { setNewFilename(e.target.value) }} className={inputClass}></input>
        {loading && <p>{t('saving')}</p>}
      </div>
    </Modal>

  </div>
}
export default ArchiveMenu
