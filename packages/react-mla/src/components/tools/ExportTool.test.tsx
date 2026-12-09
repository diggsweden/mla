// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { page } from 'vitest/browser'
import React from 'react'
import { DateTime } from 'luxon'
import { initServices, person } from '../../test-utils/setup'
import type { IExportTemplate } from '../../interfaces/configuration'
import type { ILink } from '../../interfaces/data-models'
import useMainStore from '../../store/main-store'
import useExportStore from '../../store/export-store'
import ExportTool from './ExportTool'
import ArchiveMenu from '../ribbon/ArchiveMenu'
import useAppStore from '../../store/app-store'

const plates: IExportTemplate = {
  Id: 'plates', Name: 'Registreringar', Description: 'Bara numren', Icon: 'directions_car', Version: 1,
  Format: { Type: 'csv', Delimiter: ',', Encoding: 'utf-8', Header: true, Decimal: '.', Date: 'yyyy-MM-dd' },
  Entity: { TypeId: 'fordon', Columns: [{ Value: 'fordonE2', Header: 'Regnr' }] }
}

const owns: ILink = {
  Id: 'l1', TypeId: 'LT4', FromEntityId: 'ABC123', FromEntityTypeId: 'fordon', ToEntityId: 'anna', ToEntityTypeId: 'person',
  Direction: 'TO', LabelShort: '', LabelLong: '', LabelChart: '', InternalId: 'l1', SourceSystemId: 'test', Properties: []
}

// The files that are downloaded, by name, as the browser would save them
function spyOnDownloads () {
  const blobs: Blob[] = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { blobs.push(blob as Blob); return 'blob:test' })
  const clicks = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  return { blobs, names: () => clicks.mock.contexts.map(x => (x as HTMLAnchorElement).download) }
}

beforeEach(async () => {
  localStorage.removeItem('mla.export.choices')
  localStorage.removeItem('mla.export.left')
  useExportStore.setState({ choices: {}, left: [], done: undefined })
  await initServices(config => { config.Export = { Templates: [plates] } })
  useMainStore.setState({ entities: {}, links: {}, selectedIds: [], selectedEntities: [], selectedLinks: [] })
  useMainStore.getState().addEntity(
    person('anna', { personE2: 'Anna' }),
    person('bo', { personE2: 'Bo' }),
    { ...person('ABC123', { fordonE2: 'ABC123' }), TypeId: 'fordon' }
  )
  useMainStore.getState().addLink(owns)
  useMainStore.getState().setSelected([])
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.removeItem('mla.export.choices')
  localStorage.removeItem('mla.export.left')
  useExportStore.setState({ choices: {}, left: [], done: undefined })
  useAppStore.getState().setTool(undefined)
})

test('Archive has the export under the import, unless the configuration leaves it out', async () => {
  const { unmount } = render(<ArchiveMenu />)
  await page.getByRole('button', { name: 'Archive' }).click()
  const items = page.getByRole('menuitem').elements().map(x => x.textContent)
  expect(items.slice(items.indexOf('Import…'))).toEqual(['Import…', 'Export…'])
  await page.getByRole('menuitem', { name: 'Export…' }).click()
  expect(useAppStore.getState().selectedTool).toBe('export')
  unmount()

  await initServices(config => { config.Menu = { Archive: { Export: false } } })
  render(<ArchiveMenu />)
  await page.getByRole('button', { name: 'Archive' }).click()
  await expect.element(page.getByRole('menuitem', { name: 'Import…' })).toBeInTheDocument()
  expect(page.getByRole('menuitem', { name: 'Export…' }).query()).toBeNull()
})

test('asks for a selection when nothing is selected', async () => {
  render(<ExportTool />)
  await expect.element(page.getByText('Select what you want to export in the chart')).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'Export' })).toBeDisabled()
})

test('has a row for each type of the selection, and follows it', async () => {
  useMainStore.getState().setSelected(['annaperson', 'boperson'])
  render(<ExportTool />)
  const people = page.getByRole('region', { name: 'Person' })
  await expect.element(people.getByText('· 2')).toBeInTheDocument()
  await expect.element(people.getByRole('checkbox', { name: 'Include Person' })).toBeChecked()
  await expect.element(people.getByText('All data')).toBeInTheDocument()
  await expect.element(people.getByText('Id, Person-/samordningsnummer, Kön, Förnamn, Efternamn')).toBeInTheDocument()
  await expect.element(people.getByText('+2')).toBeInTheDocument()
  await expect.element(page.getByText('person.csv')).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'Export 2' })).toBeEnabled()

  useMainStore.getState().setSelected(['annaperson', 'boperson', 'ABC123fordon', 'l1LT4'])
  await expect.element(page.getByRole('region', { name: 'Ägs/nyttjas av' })).toBeInTheDocument()
  // The things first and then the relations, each under its heading
  await expect.element(page.getByText('Things', { exact: true })).toBeInTheDocument()
  await expect.element(page.getByText('Relations', { exact: true })).toBeInTheDocument()
  await expect.element(page.getByText(`mla-export-${DateTime.now().toFormat('yyyy-MM-dd')}.zip`)).toBeInTheDocument()
  await expect.element(page.getByText('3 CSV files, one per type')).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'Export 4' })).toBeInTheDocument()
})

test('writes a type with a template of the configuration, leaves a type out and remembers the choices', async () => {
  const downloads = spyOnDownloads()
  useMainStore.getState().setSelected(['annaperson', 'ABC123fordon'])
  render(<ExportTool />)

  await page.getByRole('button', { name: 'What is exported of Bil' }).click()
  await expect.element(page.getByText('Export templates for Bil')).toBeInTheDocument()
  await expect.element(page.getByRole('menuitemradio', { name: 'All data' })).toHaveFocus()
  await page.getByRole('menuitemradio', { name: 'Registreringar' }).click()
  await expect.element(page.getByRole('region', { name: 'Bil' }).getByText('Regnr')).toBeInTheDocument()

  await page.getByRole('checkbox', { name: 'Include Person' }).click()
  await expect.element(page.getByRole('region', { name: 'Person' }).getByText('Left out')).toBeInTheDocument()
  expect(page.getByRole('button', { name: 'What is exported of Person' }).query()).toBeNull()
  await expect.element(page.getByText('bil-registreringar.csv')).toBeInTheDocument()
  await expect.element(page.getByText('One CSV file · 1 type left out')).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('mla.export.choices') ?? '')).toEqual({ fordon: 'plates' })
  expect(JSON.parse(localStorage.getItem('mla.export.left') ?? '')).toEqual(['person'])

  // A type taken in again keeps what was chosen for it
  await page.getByRole('checkbox', { name: 'Include Bil' }).click()
  await page.getByRole('checkbox', { name: 'Include Bil' }).click()
  await expect.element(page.getByRole('button', { name: 'What is exported of Bil' })).toHaveTextContent('Registreringar')

  await page.getByRole('button', { name: 'Export 1' }).click()
  expect(downloads.names()).toEqual(['bil-registreringar.csv'])
  // The text of a blob is read without the BOM, which is there in the bytes
  const bytes = new Uint8Array(await downloads.blobs[0].arrayBuffer())
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  expect(await downloads.blobs[0].text()).toBe('Regnr\r\nABC123\r\n')

  await expect.element(page.getByRole('status').getByText('Saved')).toBeInTheDocument()
  await expect.element(page.getByRole('status').getByText('bil-registreringar.csv').first()).toBeInTheDocument()
  await page.getByRole('button', { name: 'Export again' }).click()
  await expect.element(page.getByRole('button', { name: 'Export 1' })).toBeInTheDocument()
})

test('puts more than one type in a zip, with a file for each', async () => {
  const downloads = spyOnDownloads()
  useMainStore.getState().setSelected(['annaperson', 'boperson', 'l1LT4'])
  render(<ExportTool />)
  await page.getByRole('button', { name: 'Export 3' }).click()

  const name = `mla-export-${DateTime.now().toFormat('yyyy-MM-dd')}.zip`
  expect(downloads.names()).toEqual([name])
  const zip = new TextDecoder().decode(await downloads.blobs[0].arrayBuffer())
  expect(zip).toContain('person.csv')
  expect(zip).toContain('ags-nyttjas-av.csv')
  expect(zip).toContain('From;From type;To;To type;Typ\r\nABC123;Bil;anna;Person;\r\n')

  const status = page.getByRole('status')
  await expect.element(status.getByText(name)).toBeInTheDocument()
  await expect.element(status.getByText('person.csv')).toBeInTheDocument()

  // A new selection is about other things
  useMainStore.getState().setSelected(['annaperson'])
  await expect.element(page.getByRole('button', { name: 'Export 1' })).toBeInTheDocument()
})
