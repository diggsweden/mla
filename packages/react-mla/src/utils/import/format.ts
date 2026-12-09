// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { DateTime } from 'luxon'
import type { IImportFormat } from '../../interfaces/configuration'
import type { ImportFile } from './read'
import { readDate, readNumber } from './values'

// The ways of writing a date that the maker of a template can choose from, with and without the time
export const DATE_FORMATS = [
  'yyyy-MM-dd HH:mm', 'yyyy-MM-dd HH:mm:ss', 'yyyy-MM-dd', "yyyy-MM-dd'T'HH:mm:ss",
  'dd.MM.yyyy HH:mm', 'dd.MM.yyyy', 'dd/MM/yyyy HH:mm', 'dd/MM/yyyy', 'MM/dd/yyyy', 'd/M/yyyy', 'yyyyMMdd'
]

export const DELIMITERS = [';', ',', '\t', '|']

export const ENCODINGS = ['utf-8', 'windows-1252', 'iso-8859-1', 'utf-16le']

// How a format writes a date, shown in the list of formats
export function dateExample (format: string): string {
  return DateTime.fromISO('2025-01-03T14:22:00').toFormat(format)
}

const dateLike = /^\d{1,4}[-./]\d{1,2}[-./]\d{1,4}([ T]\d{1,2}[:.]\d{2}([:.]\d{2})?)?$/
const numberLike = /^[+\-\u2212]?[\d\s\u00a0\u202f.,]*\d[\d\s\u00a0\u202f.,]*$/

export function looksLikeDate (cell: string): boolean {
  return dateLike.test(cell.trim())
}

function looksLikeNumber (cell: string): boolean {
  return numberLike.test(cell.trim())
}

// The delimiter that splits the first line into the most cells
export function guessDelimiter (text: string): string {
  const first = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  const counts = DELIMITERS.map(d => first.split(d).length - 1)
  const best = Math.max(...counts)
  return best === 0 ? ';' : DELIMITERS[counts.indexOf(best)]
}

// The first format that reads every value that looks like a date in the first rows
export function guessDateFormat (file: ImportFile, current: string): string {
  const cells = file.records.slice(0, 4).flatMap(r => r.cells).filter(looksLikeDate)
  if (cells.length === 0 || cells.every(c => readDate(c, current) != null)) {
    return current
  }
  return DATE_FORMATS.find(f => cells.every(c => readDate(c, f) != null)) ?? current
}

export interface FormatProblem {
  column: string
  value: string
}

// A value of the first rows that looks like a date but cannot be read with the format
export function dateProblem (file: ImportFile, format: IImportFormat): FormatProblem | undefined {
  for (const record of file.records.slice(0, 4)) {
    const i = record.cells.findIndex(c => looksLikeDate(c) && readDate(c, format.Date) == null)
    if (i >= 0) {
      return { column: file.columns[i] ?? String(i + 1), value: record.cells[i].trim() }
    }
  }
  return undefined
}

export interface ReadCell {
  column: string
  text: string
}

// How the dates and numbers of the first row are read, so that the maker sees that the format is right
export function firstRow (file: ImportFile, format: IImportFormat, locale: string): ReadCell[] {
  const cells = file.records[0]?.cells ?? []
  return cells.flatMap((cell, i) => {
    const column = file.columns[i] ?? String(i + 1)
    if (looksLikeDate(cell)) {
      const date = readDate(cell, format.Date)
      if (date == null) return []
      const withTime = /[Hhm]/.test(format.Date)
      return [{ column, text: date.setLocale(locale).toLocaleString(withTime ? DateTime.DATETIME_MED : DateTime.DATE_MED) }]
    }
    if (looksLikeNumber(cell)) {
      const value = readNumber(cell, format.Decimal)
      return value == null ? [] : [{ column, text: value.toLocaleString(locale) }]
    }
    return []
  })
}
