// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { beforeAll, describe, expect, test } from 'vitest'
import { initServices } from '../../test-utils/setup'
import type { IImportTemplate } from '../../interfaces/configuration'
import { parseCsv } from './csv'
import { readNumber, readValue } from './values'
import { missingColumns, readCsvFile, readRows, templateQuestions } from './read'
import { summarize } from './summary'

beforeAll(async () => {
  // A payment links the accounts it is between, and creates those that are not in the chart
  await initServices(config => {
    (config.Domain as Record<string, unknown>).EventTypes = [{
      TypeId: 'payment',
      Name: 'Payment',
      Source: '',
      Properties: [
        { TypeId: 'amount', Name: 'Amount', FieldType: 'Number' },
        { TypeId: 'payer', Name: 'Payer', FieldType: 'String' },
        { TypeId: 'payee', Name: 'Payee', FieldType: 'String' }
      ],
      Generate: [{
        TypeId: 'LT6',
        Properties: [],
        LinkFrom: [{ TypeId: 'konto', PropertyTypeId: 'payer', EntityPropertyTypeId: 'kontoE1' }],
        LinkTo: [{ TypeId: 'konto', PropertyTypeId: 'payee', EntityPropertyTypeId: 'kontoE1' }]
      }]
    }]
  })
})

const format = { Type: 'csv' as const, Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',' as const, Date: 'yyyy-MM-dd HH:mm' }

describe('a csv file', () => {
  test('is read with quotes, delimiters and line breaks in values, and the line each row starts on', () => {
    const records = parseCsv('﻿a;b\r\n"x;1";"say ""hi"""\n\n"two\nlines";z\n', ';')
    expect(records).toEqual([
      { line: 1, cells: ['a', 'b'] },
      { line: 2, cells: ['x;1', 'say "hi"'] },
      { line: 4, cells: ['two\nlines', 'z'] }
    ])
  })

  test('keeps an empty last value', () => {
    expect(parseCsv('a;;', ';')).toEqual([{ line: 1, cells: ['a', '', ''] }])
  })
})

describe('a value of the file', () => {
  test('is a number with the decimal sign of the template and spaces between thousands', () => {
    expect(readNumber('-12 500,50', ',')).toBe(-12500.5)
    expect(readNumber('1.250,50', ',')).toBe(1250.5)
    expect(readNumber('1,250.50', '.')).toBe(1250.5)
    expect(readNumber('12,5,0', ',')).toBeUndefined()
  })

  test('of a choice is its value, found by its name', () => {
    const config = { TypeId: 'k', Name: 'Kön', Description: '', FieldType: 'Select' as const, FieldOptions: [{ Name: 'Man', Value: 'M' }] }
    expect(readValue('man', config, format)).toEqual({ value: 'M' })
    expect(readValue('M', config, format)).toEqual({ value: 'M' })
    expect('reason' in readValue('Annan', config, format)).toBe(true)
  })

  test('that is required and missing gives a reason, and one that is not gives no value', () => {
    const config = { TypeId: 'n', Name: 'Namn', Description: '', FieldType: 'String' as const }
    expect(readValue(' ', { ...config, Required: true }, format)).toEqual({ reason: 'Namn is missing' })
    expect(readValue(' ', config, format)).toEqual({ value: undefined })
  })
})

describe('a template', () => {
  const people: IImportTemplate = {
    Id: 'people', Name: 'People', Description: '', Version: 1, Format: format,
    Entity: { TypeId: 'person', Id: ['personE1'], Properties: { personE1: 'Pnr', personE2: 'Förnamn' } }
  }

  test('says which columns the file lacks', () => {
    const file = readCsvFile('Pnr;Namn\n1;Anna', people)
    expect(missingColumns(people, file)).toEqual(['Förnamn'])
  })

  test('reads one entity per row, and leaves out a row without an id with its line', () => {
    const file = readCsvFile('Pnr;Förnamn\n111;Anna\n;Berit\n111;Anna-Lisa\n', people)
    const result = readRows(people, file, {})
    expect(result.entities).toHaveLength(1)
    expect(result.entities[0].Id).toBe('111')
    expect(result.entities[0].Properties.find(p => p.TypeId === 'personE2')?.Value).toBe('Anna-Lisa')
    expect(result.skipped).toEqual([{ line: 3, reason: 'Person-/samordningsnummer is missing' }])
  })

  test('reads a relation, with an id of two columns', () => {
    const addresses: IImportTemplate = {
      Id: 'addresses', Name: 'Addresses', Description: '', Version: 1, Format: format,
      Link: {
        TypeId: 'LT3',
        Properties: {},
        DateFrom: 'Från',
        From: { TypeId: 'adress', Id: ['adressE1', 'adressE3'], Properties: { adressE1: 'Gata', adressE3: 'Postnr' } },
        To: { TypeId: 'person', Id: ['personE1'], Properties: { personE1: 'Pnr' } }
      }
    }
    const file = readCsvFile('Gata;Postnr;Pnr;Från\nStorgatan 4;11122;111;2020-01-01 00:00\nStorgatan 4;11122;222;\n', addresses)
    const result = readRows(addresses, file, {})
    expect(result.skipped).toEqual([])
    expect(result.entities.map(e => e.Id).sort()).toEqual(['111', '222', 'Storgatan 4 11122'])
    expect(result.links).toHaveLength(2)
    expect(result.links[0].FromEntityId).toBe('Storgatan 4 11122')
    expect(result.links[0].DateFrom?.year).toBe(2020)
  })

  test('asks the user for a value that is not in the file, and the events link and create the accounts', () => {
    const statement: IImportTemplate = {
      Id: 'statement', Name: 'Statement', Description: '', Version: 1, Format: format,
      Event: { TypeId: 'payment', Date: 'Datum', Properties: { amount: 'Belopp', payee: 'Motpart', payer: { Ask: 'Which account?' } } }
    }
    expect(templateQuestions(statement)).toEqual([{ key: 'Event:payer', question: 'Which account?', help: undefined }])

    const file = readCsvFile('Datum;Belopp;Motpart\n2025-01-03 14:22;-12 500,00;222\n2025-01-04 09:00;12,5,0;333\n2025-01-05 10:00;100;222\n', statement)
    const result = readRows(statement, file, { 'Event:payer': '111' })
    expect(result.events).toHaveLength(2)
    expect(result.events[0].Properties).toContainEqual({ TypeId: 'payer', Value: '111' })
    expect(result.events[0].Date.hour).toBe(14)
    expect(result.skipped).toEqual([{ line: 3, reason: 'Amount "12,5,0" is not a number' }])

    const summary = summarize(result, {}, {})
    expect(summary.rows.find(r => r.kind === 'entity')).toMatchObject({ typeId: 'konto', count: 2, existing: 0 })
    expect(summary.rows.find(r => r.kind === 'event')).toMatchObject({ typeId: 'payment', count: 2 })
    expect(summary.newEntities).toBe(2)
  })
})
