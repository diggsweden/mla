// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useTranslation } from 'react-i18next'
import useMainStore from '../../store/main-store'
import Icon from '../common/Icon'
import { control } from '../../utils/shortcut'

const button = 'm:w-8 m:h-8 m:flex m:items-center m:justify-center m:rounded-md m:text-white m:cursor-pointer m:enabled:hover:bg-white/15 m:disabled:opacity-40 m:disabled:cursor-default'

// Undo and redo in the header, with their shortcuts in the tooltip
export default function UndoRedo () {
  const { t } = useTranslation()
  const undo = useMainStore((state) => state.undo)
  const canUndo = useMainStore((state) => state.canUndo)
  const redo = useMainStore((state) => state.redo)
  const canRedo = useMainStore((state) => state.canRedo)

  const undoLabel = t('undo') + ' (' + control('Z') + ')'
  const redoLabel = t('redo') + ' (' + control('Y') + ')'
  return (
    <div className="m:flex m:items-center m:self-center">
      <button type="button" aria-label={undoLabel} title={undoLabel} disabled={!canUndo} onClick={undo} className={button}>
        <Icon name="undo" className="m:w-5 m:h-5" />
      </button>
      <button type="button" aria-label={redoLabel} title={redoLabel} disabled={!canRedo} onClick={redo} className={button}>
        <Icon name="redo" className="m:w-5 m:h-5" />
      </button>
    </div>
  )
}
