// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { beforeAll, describe, expect, test } from 'vitest'
import { DateTime } from 'luxon'
import { initServices, person } from '../../test-utils/setup'
import type { ILink } from '../../interfaces/data-models'
import { DEFAULT_FORMAT, allTemplate, exportFile, exportRows, fileName, formatValue, zipName } from './build'
import { csvCell, encodeText, writeCsv } from './csv'
import { writeZip } from './zip'

beforeAll(async () => {
  await initServices()
})

// The files of a zip without compression, as its local headers give them
function unzip (zip: Uint8Array): Record<string, { text: string, crc: number }> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  const files: Record<string, { text: string, crc: number }> = {}
  let at = 0
  while (view.getUint32(at, true) === 0x04034b50) {
    expect(view.getUint16(at + 8, true)).toBe(0)
    const crc = view.getUint32(at + 14, true)
    const size = view.getUint32(at + 18, true)
    const nameLength = view.getUint16(at + 26, true)
    const name = new TextDecoder().decode(zip.slice(at + 30, at + 30 + nameLength))
    const start = at + 30 + nameLength
    files[name] = { text: new TextDecoder().decode(zip.slice(start, start + size)), crc }
    at = start + size
  }
  return files
}

const link = (id: string, from: string, to: string, more: Partial<ILink> = {}): ILink => ({
  Id: id, TypeId: 'LT4', FromEntityId: from, FromEntityTypeId: 'fordon', ToEntityId: to, ToEntityTypeId: 'person',
  Direction: 'TO', LabelShort: '', LabelLong: '', LabelChart: '', InternalId: id, SourceSystemId: 'test',
  Properties: [{ TypeId: 'LT4E1', Value: 'Ägare' }], ...more
})

describe('a csv file', () => {
  test('quotes only the values that need it', () => {
    expect(csvCell('Anna')).toBe('Anna')
    expect(csvCell('Berg; Anna')).toBe('"Berg; Anna"')
    expect(csvCell('Berg, Anna', ',')).toBe('"Berg, Anna"')
    expect(csvCell('the "big" one')).toBe('"the ""big"" one"')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(writeCsv([['a', 'b;c'], ['', 'd']])).toBe('a;"b;c"\r\n;d\r\n')
  })

  test('is written as UTF-8 with a BOM, or in a one-byte encoding with ? for what it does not have', () => {
    expect([...encodeText('å')]).toEqual([0xef, 0xbb, 0xbf, 0xc3, 0xa5])
    expect([...encodeText('å€Ω', 'windows-1252')]).toEqual([0xe5, 0x80, 0x3f])
    expect([...encodeText('å€', 'iso-8859-1')]).toEqual([0xe5, 0x3f])
  })
})

describe('a zip file', () => {
  test('has the files as they are, with names in UTF-8 and the sum of each', () => {
    const zip = writeZip([
      { name: 'hello.csv', bytes: new TextEncoder().encode('hello') },
      { name: 'ägare.csv', bytes: new TextEncoder().encode('a;b\r\n') }
    ], DateTime.fromISO('2026-12-09T14:22:00'))
    const files = unzip(zip)
    expect(Object.keys(files)).toEqual(['hello.csv', 'ägare.csv'])
    expect(files['hello.csv']).toEqual({ text: 'hello', crc: 0x3610a686 })
    expect(files['ägare.csv'].text).toBe('a;b\r\n')

    // The end of the central directory says how many files there are and where the directory starts
    const view = new DataView(zip.buffer)
    const end = zip.length - 22
    expect(view.getUint32(end, true)).toBe(0x06054b50)
    expect(view.getUint16(end + 10, true)).toBe(2)
    expect(view.getUint32(view.getUint32(end + 16, true), true)).toBe(0x02014b50)
  })
})

describe('the values', () => {
  test('are written as they are read: options by name, yes or no, the date format and the decimal sign', () => {
    const select = { TypeId: 's', Name: 'S', Description: '', FieldType: 'Select' as const, FieldOptions: [{ Name: 'Kvinna', Value: '2' }] }
    expect(formatValue('2', select, DEFAULT_FORMAT)).toBe('Kvinna')
    expect(formatValue(true, { ...select, FieldType: 'Boolean' }, DEFAULT_FORMAT)).toBe('Yes')
    expect(formatValue('2025-01-03T14:22:00', { ...select, FieldType: 'Date' }, DEFAULT_FORMAT)).toBe('2025-01-03 14:22')
    expect(formatValue(1234567.5, { ...select, FieldType: 'Number' }, DEFAULT_FORMAT)).toBe('1234567,5')
    expect(formatValue('1234.5', { ...select, FieldType: 'Number' }, { ...DEFAULT_FORMAT, Decimal: '.' })).toBe('1234.5')
    expect(formatValue(undefined, undefined, DEFAULT_FORMAT)).toBe('')
  })

  test('are in files named by the type and the template, without å, ä and ö', () => {
    expect(fileName('Ägs/nyttjas av')).toBe('ags-nyttjas-av.csv')
    expect(fileName('Konto', 'Kontouppgifter')).toBe('konto-kontouppgifter.csv')
    expect(zipName(DateTime.fromISO('2026-12-09'))).toBe('mla-export-2026-12-09.zip')
  })
})

describe('all data', () => {
  test('of an entity is the id and the properties in the order of the configuration', () => {
    const anna = person('19800101-1234', { personE2: 'Anna', personE5: '2', personE4: '1980-01-01T00:00:00' })
    const group = { typeId: 'person', kind: 'entity' as const, things: [anna] }
    const rows = exportRows(allTemplate(group), group.things, () => anna)
    expect(rows[0]).toEqual(['Id', 'Person-/samordningsnummer', 'Kön', 'Förnamn', 'Efternamn', 'Födelsedatum', 'Status'])
    expect(rows[1][0]).toBe('19800101-1234')
    expect(rows[1][3]).toBe('Anna')
    expect(rows[1][5]).toBe('1980-01-01 00:00')
  })

  test('of a relation says where it goes from and to, and when it is valid only when it has a time', () => {
    const car = { ...person('ABC123'), TypeId: 'fordon' }
    const anna = person('anna')
    const owns = link('l1', 'ABC123', 'anna', { DateFrom: DateTime.fromISO('2024-05-01T08:00:00') })
    const group = { typeId: 'LT4', kind: 'link' as const, things: [owns] }
    const entityOf = (id: string) => id === 'anna' ? anna : car
    expect(exportRows(allTemplate(group), group.things, entityOf)).toEqual([
      ['From', 'From type', 'To', 'To type', 'Typ', 'Valid from'],
      ['ABC123', 'Bil', 'anna', 'Person', 'Ägare', '2024-05-01 08:00']
    ])
    expect(allTemplate({ ...group, things: [link('l2', 'ABC123', 'anna')] }).Link?.DateFrom).toBeUndefined()
  })

  test('is written with a template in its own format, and without headers when it has none', () => {
    const anna = person('anna', { personE2: 'Anna; Maria' }, { LabelShort: 'Anna Berg' })
    const group = { typeId: 'person', kind: 'entity' as const, things: [anna] }
    const template = {
      Id: 'names', Name: 'Namn', Description: '', Version: 1 as const,
      Format: { ...DEFAULT_FORMAT, Delimiter: ',', Encoding: 'windows-1252', Header: false },
      Entity: { TypeId: 'person', Columns: [{ Value: '$Label', Header: 'Namn' }, { Value: 'personE2', Header: 'Förnamn' }, { Value: '$Type', Header: 'Typ' }] }
    }
    const file = exportFile(group, template, () => anna)
    expect(file.name).toBe('person-namn.csv')
    expect(new TextDecoder('windows-1252').decode(file.bytes)).toBe('Anna Berg,Anna; Maria,Person\r\n')
  })
})
