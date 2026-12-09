// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { page } from 'vitest/browser'
import React from 'react'
import { initServices } from '../../test-utils/setup'
import type { IImportTemplate } from '../../interfaces/configuration'
import TemplateImportTool from './TemplateImportTool'
import ArchiveMenu from '../ribbon/ArchiveMenu'
import useImportStore from '../../store/import-store'
import useMainStore from '../../store/main-store'

afterEach(() => {
  cleanup()
})

const format = { Type: 'csv' as const, Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',' as const, Date: 'yyyy-MM-dd' }

const people: IImportTemplate = {
  Id: 'people', Name: 'People', Description: 'People with their names', Icon: 'person', Version: 1, Format: format,
  Entity: { TypeId: 'person', Id: ['personE1'], Properties: { personE1: 'Pnr', personE2: 'Name', personE3: { Ask: 'Which family?', Help: 'As written in the register' } } }
}
const cars: IImportTemplate = {
  Id: 'cars', Name: 'Cars', Description: 'Cars', Version: 1, Format: format,
  Entity: { TypeId: 'fordon', Id: ['fordonE2'], Properties: { fordonE2: 'Reg' } }
}

async function setup (change?: (config: Record<string, unknown>) => void) {
  await initServices(config => {
    config.Import = { Templates: [people, cars] }
    change?.(config)
  })
}

test('a file is read with the template, the question answered, and everything added is undone in one step', async () => {
  await setup()
  useImportStore.getState().open()
  render(<TemplateImportTool />)

  await page.getByRole('radio', { name: /People/ }).click()
  await expect.element(page.getByText('People reads files with the columns Pnr, Name.')).toBeInTheDocument()

  useImportStore.getState().setFile('people.csv', 40, 'Pnr;Name\nimport-1;Anna\nimport-2;Berit\n;Nobody\n')
  await page.getByRole('textbox', { name: 'Which family?' }).fill('Berg')

  await expect.element(page.getByText('1 row of the file cannot be read')).toBeInTheDocument()
  await page.getByRole('button', { name: 'Add 2 to the chart' }).click()
  await expect.element(page.getByText('Added to the chart')).toBeInTheDocument()
  await expect.element(page.getByText('people.csv')).toBeInTheDocument()

  const anna = useMainStore.getState().entities['import-1person']
  expect(anna).toBeDefined()
  expect(anna[0].Properties).toContainEqual({ TypeId: 'personE3', Value: 'Berg' })

  useMainStore.getState().undo()
  expect(useMainStore.getState().entities['import-1person']).toBeUndefined()
  expect(useMainStore.getState().entities['import-2person']).toBeUndefined()
})

test('a file without the columns of the template cannot be added', async () => {
  await setup()
  useImportStore.getState().open()
  useImportStore.getState().chooseTemplate(cars)
  render(<TemplateImportTool />)

  useImportStore.getState().setFile('calls.csv', 20, 'A;B\n1;2\n')
  await expect.element(page.getByText('The file cannot be read with the template Cars')).toBeInTheDocument()
  await expect.element(page.getByText('Reg')).toBeInTheDocument()
  expect(page.getByRole('button', { name: /to the chart/ }).query()).toBeNull()
})

test('Archive has the import, unless the configuration leaves it out', async () => {
  await setup()
  const { unmount } = render(<ArchiveMenu />)
  await page.getByRole('button', { name: 'Archive' }).click()
  await expect.element(page.getByRole('menuitem', { name: 'Import…' })).toBeInTheDocument()
  unmount()

  await setup(config => { config.Menu = { Archive: { Import: false } } })
  render(<ArchiveMenu />)
  await page.getByRole('button', { name: 'Archive' }).click()
  await expect.element(page.getByRole('menuitem', { name: /Save/ }).first()).toBeInTheDocument()
  expect(page.getByRole('menuitem', { name: 'Import…' }).query()).toBeNull()
})
