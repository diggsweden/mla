// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IPropertyConfiguration } from '../../interfaces/configuration'
import type { IEntity, ILink } from '../../interfaces/data-models'
import Modal from '../common/Modal'
import PropertyFields from './PropertyFields'

export const sectionLabel = 'm:text-[12px] m:font-bold m:tracking-wider m:uppercase m:text-gray-600'

interface Props<T extends IEntity | ILink> {
  title: string
  createLabel: string
  top: ReactNode
  choice?: ReactNode
  item: T
  configs: IPropertyConfiguration[]
  // The fields start over when the key changes, as with another type
  fieldsKey: string
  onChange: (item: T) => void
  onSave: () => void
  onCancel: () => void
}

function CreateDialog<T extends IEntity | ILink> (props: Props<T>) {
  const { t } = useTranslation()
  // Valid until a field says it is not, as a type without properties has no fields
  const [valid, setValid] = useState(true)
  const [invalid, setInvalid] = useState<string[]>([])
  const [fieldsKey, setFieldsKey] = useState(props.fieldsKey)
  if (fieldsKey !== props.fieldsKey) {
    setFieldsKey(props.fieldsKey)
    setInvalid([])
  }

  const missing = invalid.map(key => props.configs.find(p => p.TypeId === key)?.Name).filter(Boolean)
  const hasRequired = props.configs.some(p => p.Required)

  return (
    <Modal mode="save" show={true} valid={valid} title={props.title} positiveLabel={props.createLabel} fitScreen
      footerNote={!valid && missing.length > 0 ? <span className="m:text-[13px] m:text-red-700">{t('fill in', { names: missing.join(', ') })}</span> : undefined}
      onNegative={props.onCancel} onPositive={props.onSave}>
      <div className="m:shrink-0 m:text-left m:border-b m:border-gray-200">
        {props.top}
      </div>

      <div className="mla-form-fields m:min-h-0 m:flex-1 m:overflow-y-auto">
        {props.choice}
        <div className="m:flex m:items-baseline m:justify-between m:text-left m:px-6 m:pt-4">
          <span className={sectionLabel}>{t('details')}</span>
          {hasRequired && <span className="m:text-[12px] m:text-gray-600">{t('required fields')}</span>}
        </div>
        <PropertyFields key={props.fieldsKey} item={props.item} validChanged={setValid}
          // The fields report their validity on every render
          invalidChanged={(keys) => { setInvalid(current => (current.join() === keys.join() ? current : keys)) }}
          onChange={props.onChange} />
      </div>
    </Modal>
  )
}

export default CreateDialog
