// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { page } from 'vitest/browser'
import React from 'react'
import { initServices } from '../../test-utils/setup'
import type { IImportTemplate } from '../../interfaces/configuration'
import TemplateImportTool from './TemplateImportTool'
import useImportStore from '../../store/import-store'
import { templateFile } from '../../utils/import/own-templates'

const format = { Type: 'csv' as const, Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',' as const, Date: 'yyyy-MM-dd' }
const mine: IImportTemplate = {
  Id: 'mine', Name: 'Mine', Description: 'People of my own', Version: 1, Format: format,
  Entity: { TypeId: 'person', Id: ['personE1'], Properties: { personE1: 'Pnr', personE2: 'Name' } }
}

beforeEach(async () => {
  localStorage.removeItem('mla.import.templates')
  useImportStore.setState({ own: [], template: undefined, file: undefined, done: undefined })
  await initServices(config => {
    config.Import = { Templates: [{ ...mine, Id: 'config', Name: 'From the configuration', Description: 'Given' }] }
  })
})

afterEach(() => {
  cleanup()
  // The templates of this browser are not left for the tests that follow
  localStorage.removeItem('mla.import.templates')
  useImportStore.setState({ own: [], template: undefined, file: undefined, done: undefined })
})

test('a template of this browser is removed after a question, and those of the configuration have no menu', async () => {
  useImportStore.getState().saveTemplate(mine)
  render(<TemplateImportTool />)
  expect(page.getByRole('button', { name: 'More for From the configuration' }).query()).toBeNull()

  await page.getByRole('button', { name: 'More for Mine' }).click()
  await expect.element(page.getByRole('menuitem', { name: 'Change template…' })).toHaveFocus()
  await page.getByRole('menuitem', { name: 'Remove…' }).click()
  await expect.element(page.getByText('The template Mine is removed from this browser.', { exact: false })).toBeInTheDocument()
  await page.getByRole('button', { name: 'Remove' }).click()

  await expect.element(page.getByRole('radio', { name: /Mine/ })).not.toBeInTheDocument()
  expect(useImportStore.getState().own).toEqual([])
  expect(localStorage.getItem('mla.import.templates')).toBe('[]')
})

test('a template is changed in the guide, filled in, and keeps its place', async () => {
  useImportStore.getState().saveTemplate(mine)
  useImportStore.getState().saveTemplate({ ...mine, Id: 'other', Name: 'Other' })
  render(<TemplateImportTool />)

  await page.getByRole('button', { name: 'More for Mine' }).click()
  await page.getByRole('menuitem', { name: 'Change template…' }).click()
  await expect.element(page.getByRole('heading', { name: 'Change import template' })).toBeInTheDocument()
  await page.getByLabelText('Choose file').last().upload(new File(['Pnr,Name\n1,Anna\n'], 'people.csv'))
  // The format of the template is kept, and not guessed from the file
  await expect.element(page.getByLabelText('Delimiter')).toHaveValue(';')
  await page.getByLabelText('Delimiter').selectOptions(',')
  await page.getByRole('button', { name: 'Next' }).click()

  await expect.element(page.getByRole('radio', { name: /A thing/ })).toHaveAttribute('aria-checked', 'true')
  await expect.element(page.getByLabelText(/^Förnamn/)).toHaveValue('column:Name')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect.element(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Mine')
  await page.getByRole('textbox', { name: 'Name' }).fill('Mine, comma')
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const own = useImportStore.getState().own
  expect(own.map(x => x.Name)).toEqual(['Mine, comma', 'Other'])
  expect(own[0]).toMatchObject({ Id: 'mine', Format: { Delimiter: ',' } })
})

test('a file that does not fit a template of this browser offers to change the template, with the file', async () => {
  useImportStore.getState().saveTemplate(mine)
  render(<TemplateImportTool />)
  useImportStore.getState().setFile('other.csv', 10, 'Personnummer;Name\n1;Anna\n')

  await page.getByRole('button', { name: 'Change the template' }).click()
  await expect.element(page.getByRole('heading', { name: 'Change import template' })).toBeInTheDocument()
  await expect.element(page.getByRole('dialog').getByText('other.csv')).toBeInTheDocument()
})

test('a template is read from a file, when this version of MLA can read it with the types of the configuration', async () => {
  render(<TemplateImportTool />)
  const input = page.getByLabelText('Read template')

  await input.upload(new File([JSON.stringify({ ...mine, Version: 2 })], 'new.json'))
  await expect.element(page.getByText('The template is of version 2, which this version of MLA cannot read.')).toBeInTheDocument()
  await input.upload(new File([JSON.stringify({ ...mine, Entity: { ...mine.Entity, TypeId: 'ship' } })], 'ship.json'))
  await expect.element(page.getByText('Mine uses types that are not in the configuration: ship.')).toBeInTheDocument()
  await input.upload(new File([JSON.stringify({ ...mine, Entity: { ...mine.Entity, Properties: { ...mine.Entity?.Properties, wings: 'W' } } })], 'wings.json'))
  await expect.element(page.getByText('Mine uses properties that are not in the configuration: wings.')).toBeInTheDocument()

  await input.upload(new File([JSON.stringify({ ...mine, Id: 'config' })], 'mine.json'))
  await expect.element(page.getByRole('radio', { name: /Mine/ })).toHaveAttribute('aria-checked', 'true')
  // The template takes an id of its own, as the configuration has one with the same id
  expect(useImportStore.getState().own[0].Id).not.toBe('config')
})

test('a template file says it is for the import, and an export template is not read in as one', async () => {
  const file = JSON.parse(templateFile(mine)) as Record<string, unknown>
  expect(file.Kind).toBe('import')

  render(<TemplateImportTool />)
  const input = page.getByLabelText('Read template')
  await input.upload(new File([JSON.stringify({ ...file, Kind: 'export' })], 'export.json'))
  await expect.element(page.getByText('This is an export template. Read it in under Export.')).toBeInTheDocument()
  // A file saved before Kind was written is known by its parts
  const old = { Id: 'old', Name: 'Old', Description: '', Version: 1, Format: mine.Format, Entity: { TypeId: 'person', Columns: [{ Value: '$Id', Header: 'Id' }] } }
  await input.upload(new File([JSON.stringify(old)], 'old.json'))
  await expect.element(page.getByText('This is an export template. Read it in under Export.')).toBeInTheDocument()

  await input.upload(new File([JSON.stringify(file)], 'mine.json'))
  await expect.element(page.getByRole('radio', { name: /Mine/ })).toHaveAttribute('aria-checked', 'true')
  // Where the template is kept says what it is for
  expect(useImportStore.getState().own[0]).toEqual(mine)
  expect(localStorage.getItem('mla.import.templates')).not.toContain('Kind')
})

test('many templates can be searched', async () => {
  for (let i = 1; i <= 9; i++) {
    useImportStore.getState().saveTemplate({ ...mine, Id: 'm' + i, Name: 'Template ' + i })
  }
  render(<TemplateImportTool />)
  await page.getByRole('searchbox', { name: 'Search templates' }).fill('template 7')
  await expect.element(page.getByRole('radio')).toHaveAccessibleName(/Template 7/)
  await page.getByRole('searchbox', { name: 'Search templates' }).fill('nothing')
  await expect.element(page.getByText('No template matches "nothing".')).toBeInTheDocument()
})
