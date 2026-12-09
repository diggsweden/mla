// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import React from 'react'
import { initServices, person } from '../../../test-utils/setup'
import type { IExportTemplate } from '../../../interfaces/configuration'
import type { ILink } from '../../../interfaces/data-models'
import useMainStore from '../../../store/main-store'
import useExportStore from '../../../store/export-store'
import { templateFile } from '../../../utils/import/own-templates'
import ExportTool from '../../tools/ExportTool'

const format = { Type: 'csv' as const, Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',' as const, Date: 'yyyy-MM-dd HH:mm' }
const mine: IExportTemplate = {
  Id: 'mine', Name: 'Mina bilar', Description: '', Version: 1, Format: format,
  Entity: { TypeId: 'fordon', Columns: [{ Value: 'fordonE2', Header: 'Regnr' }] }
}

const owns: ILink = {
  Id: 'l1', TypeId: 'LT4', FromEntityId: 'ABC123', FromEntityTypeId: 'fordon', ToEntityId: 'anna', ToEntityTypeId: 'person',
  Direction: 'TO', LabelShort: '', LabelLong: '', LabelChart: '', InternalId: 'l1', SourceSystemId: 'test', Properties: [{ TypeId: 'LT4E1', Value: 'Ägare' }]
}

function reset () {
  localStorage.removeItem('mla.export.choices')
  localStorage.removeItem('mla.export.templates')
  localStorage.removeItem('mla.export.left')
  useExportStore.setState({ own: [], choices: {}, left: [], done: undefined })
}

beforeEach(async () => {
  reset()
  await initServices()
  useMainStore.setState({ entities: {}, links: {}, selectedIds: [], selectedEntities: [], selectedLinks: [] })
  useMainStore.getState().addEntity(
    person('anna', { personE2: 'Anna' }, { LabelShort: 'Anna Berg' }),
    { ...person('ABC123', { fordonE1: 'Volvo', fordonE2: 'ABC123' }), TypeId: 'fordon' }
  )
  useMainStore.getState().addLink(owns)
  useMainStore.getState().setSelected(['ABC123fordon', 'l1LT4'])
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  // The templates of this browser are not left for the tests that follow
  reset()
})

test('a new template for a type is made with the columns, their order and headers, and is chosen for the type', async () => {
  render(<ExportTool />)
  await page.getByRole('button', { name: 'What is exported of Bil' }).click()
  await page.getByRole('menuitem', { name: 'New template for Bil…' }).click()

  const dialog = page.getByRole('dialog')
  await expect.element(dialog.getByRole('heading', { name: 'New export template' })).toBeInTheDocument()
  await expect.element(dialog.getByRole('combobox', { name: 'Type' })).toHaveDisplayValue('Bil')
  // All data to begin with: the id and the properties
  await expect.element(dialog.getByRole('checkbox', { name: 'Id' })).toBeChecked()
  await expect.element(dialog.getByRole('checkbox', { name: 'Färg' })).toBeChecked()
  await expect.element(dialog.getByRole('checkbox', { name: 'Label' })).not.toBeChecked()

  await dialog.getByRole('checkbox', { name: 'Id' }).click()
  await dialog.getByRole('checkbox', { name: 'Färg' }).click()
  await dialog.getByRole('textbox', { name: 'Header of Registreringsnummer' }).fill('Regnr')
  // The arrow keys move a column, here Registreringsnummer above Bilmärke
  ;(dialog.getByRole('button', { name: /^Move Registreringsnummer/ }).element() as HTMLButtonElement).focus()
  await userEvent.keyboard('{ArrowUp}')
  await expect.element(dialog.getByRole('columnheader').first()).toHaveTextContent('Regnr')
  await expect.element(dialog.getByRole('cell', { name: 'ABC123' })).toBeInTheDocument()

  const save = dialog.getByRole('button', { name: 'Save', exact: true })
  await expect.element(save).toBeDisabled()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Bilar till banken')
  await save.click()

  await expect.element(page.getByRole('button', { name: 'What is exported of Bil' })).toHaveTextContent('Bilar till bankenOwn')
  const saved = useExportStore.getState().own[0]
  expect(saved.Entity).toEqual({ TypeId: 'fordon', Columns: [{ Value: 'fordonE2', Header: 'Regnr' }, { Value: 'fordonE1', Header: 'Bilmärke' }] })
  expect(localStorage.getItem('mla.export.templates')).not.toContain('Kind')
  await expect.element(page.getByRole('region', { name: 'Bil' }).getByText('Regnr, Bilmärke')).toBeInTheDocument()
})

test('a template for a relation has where it goes from and to, and the selected relations as a preview', async () => {
  render(<ExportTool />)
  await page.getByRole('button', { name: 'What is exported of Ägs/nyttjas av' }).click()
  await page.getByRole('menuitem', { name: 'New template for Ägs/nyttjas av…' }).click()

  const dialog = page.getByRole('dialog')
  const from = dialog.getByRole('group', { name: 'From · Bil' })
  const to = dialog.getByRole('group', { name: 'To · Person' })
  await expect.element(from.getByRole('checkbox', { name: 'Id' })).toBeChecked()
  await expect.element(to.getByRole('checkbox', { name: 'Id' })).toBeChecked()
  await to.getByRole('checkbox', { name: 'Label' }).click()
  await dialog.getByRole('checkbox', { name: 'Valid from' }).click()

  const headers = dialog.getByRole('columnheader').elements().map(x => x.textContent)
  expect(headers).toEqual(['From', 'To', 'Label', 'Typ', 'Valid from'])
  await expect.element(dialog.getByRole('cell', { name: 'Anna', exact: true })).toBeInTheDocument()
  await expect.element(dialog.getByText('1 of 1 selected', { exact: false })).toBeInTheDocument()

  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Ägare')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  expect(useExportStore.getState().own[0].Link).toEqual({
    TypeId: 'LT4', DateFrom: 'Valid from', DateTo: undefined,
    Columns: [{ Value: 'LT4E1', Header: 'Typ' }],
    From: { Columns: [{ Value: '$Id', Header: 'From' }] },
    To: { Columns: [{ Value: '$Id', Header: 'To' }, { Value: '$Label', Header: 'Label' }] }
  })
})

test('a template of this browser is changed, saved as a file and removed where it is chosen', async () => {
  useExportStore.getState().saveTemplate(mine)
  const clicks = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  const blobs: Blob[] = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { blobs.push(blob as Blob); return 'blob:test' })
  render(<ExportTool />)

  const choice = page.getByRole('button', { name: 'What is exported of Bil' })
  await choice.click()
  await page.getByRole('menuitem', { name: 'Save as file' }).click()
  expect((clicks.mock.contexts[0] as HTMLAnchorElement).download).toBe('Mina bilar.json')
  expect(JSON.parse(await blobs[0].text())).toEqual({ Kind: 'export', ...mine })

  await choice.click()
  await page.getByRole('menuitem', { name: 'Change template…' }).click()
  const dialog = page.getByRole('dialog')
  await expect.element(dialog.getByRole('heading', { name: 'Change export template' })).toBeInTheDocument()
  await expect.element(dialog.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Mina bilar')
  await expect.element(dialog.getByRole('textbox', { name: 'Header of Registreringsnummer' })).toHaveValue('Regnr')
  await expect.element(dialog.getByRole('checkbox', { name: 'Id' })).not.toBeChecked()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Mina fordon')

  // Closing with changes asks first
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect.element(page.getByRole('button', { name: 'Continue with the template' })).toHaveFocus()
  await page.getByRole('button', { name: 'Continue with the template' }).click()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  expect(useExportStore.getState().own.map(x => x.Name)).toEqual(['Mina fordon'])

  await choice.click()
  await page.getByRole('menuitem', { name: 'Remove…' }).click()
  await page.getByRole('button', { name: 'Remove' }).click()
  await expect.element(choice).toHaveTextContent('All data')
  expect(useExportStore.getState().own).toEqual([])
  expect(useExportStore.getState().choices).toEqual({})
})

test('a template is read from a file, and an import template is not', async () => {
  render(<ExportTool />)
  const input = page.getByLabelText('Read template')
  await input.upload(new File([templateFile({ ...mine, Entity: undefined, Event: { TypeId: 'x' } })], 'import.json'))
  await expect.element(page.getByText('This is an import template. Read it in under Import.')).toBeInTheDocument()
  await input.upload(new File([templateFile({ ...mine, Entity: { TypeId: 'fordon', Columns: [{ Value: 'wings', Header: 'W' }] } }, 'export')], 'w.json'))
  await expect.element(page.getByText('Mina bilar uses properties that are not in the configuration: wings.')).toBeInTheDocument()

  await input.upload(new File([templateFile(mine, 'export')], 'mine.json'))
  await expect.element(page.getByRole('button', { name: 'What is exported of Bil' })).toHaveTextContent('Mina bilarOwn')
  expect(useExportStore.getState().own).toEqual([mine])
})

test('templates are not made where the configuration leaves it out', async () => {
  await initServices(config => { config.Menu = { Archive: { ExportTemplates: false } } })
  useExportStore.getState().saveTemplate(mine)
  render(<ExportTool />)
  await page.getByRole('button', { name: 'What is exported of Bil' }).click()
  await expect.element(page.getByRole('menuitem', { name: 'Save as file' })).toBeInTheDocument()
  expect(page.getByRole('menuitem', { name: /New template/ }).query()).toBeNull()
  expect(page.getByRole('menuitem', { name: 'Change template…' }).query()).toBeNull()
  expect(page.getByLabelText('Read template').query()).toBeNull()
})
