// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import useMainStore from '../../store/main-store'
import useSearchStore from '../../store/search-state'
import { getContextValue, setContextValue } from '../../utils/context'
import queryService from '../../services/queryService'
import Modal from '../common/Modal'
import SaveImageDialog from '../modal/SaveImageDialog'
import { Item, Section, Separator } from '../common/menu-parts'
import configService from '../../services/configurationService'
import { useTranslation } from 'react-i18next'
import HeaderMenu from './HeaderMenu'

const fileApiSupported = Boolean(window.File && window.FileReader && window.FileList && window.Blob)

// The menu Arkiv in the header: open and save the chart, save it as a picture, and the imports of the configuration.
// Imports made by a plugin are in Tillägg instead
function ArchiveMenu () {
  const config = configService.getConfiguration()
  const { t } = useTranslation();

  const save = useMainStore((state) => state.save)
  const open = useMainStore((state) => state.open)
  const setDirty = useMainStore((state) => state.setDirty)
  const context = useMainStore((state) => state.context)
  const setContext = useMainStore((state) => state.setContext)


  const [showSave, setShowSave] = useState(false)
  const [showPicture, setShowPicture] = useState(false)
  const [newFilename, setNewFilename] = useState('')
  const [loading, setLoading] = useState(false)

  const filename = getContextValue(context, 'filename')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const setImportTool = useSearchStore(state => state.setImportTool)
  const imports = config.Menu?.Archive?.Import === false ? [] : configService.getImportServices().filter(i => i.TransformFunction == null)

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

  function closeSave () {
    setNewFilename('')
    setShowSave(false)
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
  const saveImageAction = config.SaveImage != null && config.SaveImage.length > 0 ? () => { setShowPicture(true) } : undefined
  const noFile = fileApiSupported ? undefined : t('not supported')
  return <div className="m:relative m:self-center">
    <input
      type="file"
      accept="application/json"
      ref={fileInputRef}
      onChange={event => { fileChange(event) }}
      hidden
    />
    <HeaderMenu label={t('archive')}>
      {run => <>
        {config.Open === 'file' &&
          <Item icon="file_open" label={t('open') + '…'} reason={noFile} onClick={run(() => { fileInputRef.current?.click() })} />}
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
      </>}
    </HeaderMenu>
    <Modal mode="save" show={showSave} title={t('save as')} onNegative={closeSave} onPositive={() => { saveRemote(newFilename) }}>
      <div className="m:text-start m:px-4 m:py-1">
        <span className="m:mb-1 m:text-sm m:font-medium m:text-gray-900">{t('filename')}</span>
        <input type="text" value={newFilename} onChange={(e) => { setNewFilename(e.target.value) }} className={inputClass}></input>
        {loading && <p>{t('saving')}</p>}
      </div>
    </Modal>

    {showPicture && <SaveImageDialog onClose={() => { setShowPicture(false) }} />}

  </div>
}
export default ArchiveMenu
