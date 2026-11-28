// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { type IEntity, type ILink } from '../../interfaces/data-models'
import configService from '../../services/configurationService'
import Property from '../common/Property'
import { produce } from 'immer'
import { IPropertyConfiguration } from '../../interfaces/configuration'
import useAppStore from '../../store/app-store'

interface Props<T extends IEntity | ILink> {
  item: T
  validChanged: (valid: boolean) => void
  invalidChanged?: (typeIds: string[]) => void
  onChange: (item: T) => void
}

function PropertyFields<T extends IEntity | ILink> (props: Props<T>) {
  const fieldHelp = useAppStore((state) => state.fieldHelp)
  const { item, onChange } = props

  const [properties, setProperties] = useState(configService.getProperties(item))
  function setProperty (prop: IPropertyConfiguration, value?: string | number | boolean) {
    const up = produce(item, (draft: IEntity | ILink) => {
      const existing = draft.Properties.find(p => p.TypeId === prop.TypeId)
      if (existing) {
        existing.Value = value
      } else {
        draft.Properties.push({
          GlobalType: prop.GlobalType,
          TypeId: prop.TypeId,
          Value: value
        })
      }
    })
    
    setProperties(configService.getProperties(up))
    onChange(up)
  }

  const validMap = useRef<Record<string, boolean>>({})
  function setValidity (id: string, validity: boolean) {
    validMap.current = {
      ...validMap.current,
      [id]: validity
    }
    props.validChanged(!Object.values(validMap.current).some(v => !v))
    props.invalidChanged?.(Object.keys(validMap.current).filter(key => !validMap.current[key]))
  }

  // Report the initial item to the parent when mounting
  const reportItem = useEffectEvent(() => { onChange(item) })
  useEffect(() => {
    reportItem()
  }, [])

  let first = -1
  // Two fields to a row, and a multiline field on a row of its own
  const alone = new Set<string>()
  let pending: string | undefined
  for (const e of properties) {
    if (e.propertyConfiguration.FieldType === 'Multiline') {
      if (pending != null) alone.add(pending)
      pending = undefined
    } else if (pending == null) {
      pending = e.propertyConfiguration.TypeId
    } else {
      pending = undefined
    }
  }
  if (pending != null) alone.add(pending)

  return (
    <div className="m:grid m:grid-cols-2 m:gap-x-3 m:gap-y-3 m:text-left m:px-6 m:pt-2 m:pb-6 m:w-full">
      {properties.map(e => {
        first++
        const config = e.propertyConfiguration
        return (
          // A field alone on its row keeps its width, and its explanation gets the whole row
          <div key={config.TypeId} className={config.FieldType === 'Multiline' || alone.has(config.TypeId) ? 'm:col-span-2 m:[&_textarea]:min-h-24' : config.FieldType === 'Boolean' ? 'm:self-end m:pb-1' : undefined}>
            <Property
              helpOpen={fieldHelp}
              helpBelow
              fieldClassName={alone.has(config.TypeId) ? 'm:w-[calc(50%-0.375rem)]' : undefined}
              value={e.property?.Value}
              config={config.Required ? { ...config, Name: config.Name + ' *' } : config}
              autofocus={first === 0}
              validChanged={(validity) => { setValidity(config.TypeId, validity) }}
              onChange={(newValue) => { setProperty(config, newValue) }} />
          </div>
        )
      })}
    </div>
  )
}

export default PropertyFields
