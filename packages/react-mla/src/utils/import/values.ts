// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { DateTime } from 'luxon'
import { t } from 'i18next'
import type { IImportFormat, IPropertyConfiguration } from '../../interfaces/configuration'
import { toDateString } from '../date'

export type ReadValue = { value: string | number | boolean | undefined } | { reason: string }

const spaces = /[\s\u00a0\u202f]/g

// A number as the file writes it, with the decimal sign of the template and spaces between the thousands
export function readNumber (raw: string, decimal: ',' | '.'): number | undefined {
  let text = raw.replace(spaces, '').replace(/^\u2212/, '-')
  text = decimal === ',' ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) {
    return undefined
  }
  return Number(text)
}

// A date as the file writes it, in the format of the template
export function readDate (raw: string, format: string): DateTime | undefined {
  const date = DateTime.fromFormat(raw.trim(), format)
  return date.isValid ? date : undefined
}

const yes = ['ja', 'yes', 'true', '1', 'x', 'j', 'y']
const no = ['nej', 'no', 'false', '0', 'n']

// The value of a property, from the text in the file. An empty text gives no value, or a reason when the property is required
export function readValue (raw: string | undefined, config: IPropertyConfiguration, format: IImportFormat): ReadValue {
  const text = (raw ?? '').trim()
  if (text === '') {
    return config.Required === true ? { reason: t('import missing', { name: config.Name }) } : { value: undefined }
  }

  switch (config.FieldType?.toLowerCase()) {
    case 'number': {
      const value = readNumber(text, format.Decimal)
      return value === undefined ? { reason: t('import not a number', { name: config.Name, value: text }) } : { value }
    }
    case 'date': {
      const value = readDate(text, format.Date)
      return value === undefined ? { reason: t('import not a date', { name: config.Name, value: text, format: format.Date }) } : { value: toDateString(value) }
    }
    case 'boolean': {
      const lower = text.toLowerCase()
      if (yes.includes(lower)) return { value: true }
      if (no.includes(lower)) return { value: false }
      return { reason: t('import not yes or no', { name: config.Name, value: text }) }
    }
    case 'select': {
      const lower = text.toLowerCase()
      const option = config.FieldOptions?.find(o => o.Value === text) ?? config.FieldOptions?.find(o => o.Name.toLowerCase() === lower)
      return option === undefined ? { reason: t('import not an option', { name: config.Name, value: text }) } : { value: option.Value }
    }
    default:
      return { value: text }
  }
}
