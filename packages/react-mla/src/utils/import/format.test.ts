// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { describe, expect, test } from 'vitest'
import { dateProblem, firstRow, guessDateFormat, guessDelimiter } from './format'
import type { ImportFile } from './read'

const format = { Type: 'csv' as const, Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',' as const, Date: 'yyyy-MM-dd HH:mm' }

function file (rows: string[][]): ImportFile {
  return { columns: rows[0], records: rows.slice(1).map((cells, i) => ({ line: i + 2, cells })) }
}

describe('the format of a sample file', () => {
  test('has the delimiter that splits the first line the most', () => {
    expect(guessDelimiter('﻿a;b;c\n1;2;3')).toBe(';')
    expect(guessDelimiter('a,b\t"c,d"\n')).toBe(',')
    expect(guessDelimiter('a\tb\tc\n')).toBe('\t')
    expect(guessDelimiter('one column\n')).toBe(';')
  })

  test('has the first date format that reads the dates of the first rows', () => {
    const dotted = file([['Datum', 'Belopp'], ['03.01.2025', '12,5'], ['07.01.2025', '1']])
    expect(guessDateFormat(dotted, 'yyyy-MM-dd HH:mm')).toBe('dd.MM.yyyy')
    const iso = file([['Datum'], ['2025-01-03 14:22']])
    expect(guessDateFormat(iso, 'yyyy-MM-dd HH:mm')).toBe('yyyy-MM-dd HH:mm')
  })

  test('says which date cannot be read, and shows how the first row is read when they can', () => {
    const rows = file([['Datum', 'Text', 'Belopp'], ['2025-01-03 14:22', 'Faktura 1043', '-12 500,00']])
    expect(dateProblem(rows, { ...format, Date: 'dd.MM.yyyy' })).toEqual({ column: 'Datum', value: '2025-01-03 14:22' })
    expect(dateProblem(rows, format)).toBeUndefined()
    const read = firstRow(rows, format, 'en')
    expect(read.map(r => r.column)).toEqual(['Datum', 'Belopp'])
    expect(read[1].text).toBe('-12,500')
  })
})
