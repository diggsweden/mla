// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { page } from 'vitest/browser'
import React from 'react'
import { initServices } from '../../../test-utils/setup'
import NewTemplateDialog from './NewTemplateDialog'
import TemplateImportTool from '../../tools/TemplateImportTool'
import useImportStore from '../../../store/import-store'

// A payment links the accounts it is between
async function setup (change?: (config: Record<string, unknown>) => void) {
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
    change?.(config)
  })
}

beforeEach(() => {
  localStorage.removeItem('mla.import.templates')
  useImportStore.setState({ own: [] })
})

afterEach(() => {
  cleanup()
})

const sample = new File(['Date,Amount,Payee\n03.01.2025,"-12,50",111\n04.01.2025,7,222\n05.01.2025,x,333\n'], 'statement.csv', { type: 'text/csv' })

test('a template for events is made from a sample file, tried and saved in the browser', async () => {
  await setup()
  render(<NewTemplateDialog onClose={() => {}} />)

  await page.getByLabelText('Choose file').upload(sample)
  // The delimiter and the way dates are written are found in the file
  await expect.element(page.getByText('statement.csv')).toBeInTheDocument()
  await expect.element(page.getByLabelText('Delimiter')).toHaveValue(',')
  await expect.element(page.getByLabelText('Dates are written as')).toHaveValue('dd.MM.yyyy')

  // A format that cannot read the dates stops the guide
  await page.getByLabelText('Dates are written as').selectOptions('yyyy-MM-dd')
  await expect.element(page.getByText(/Date: "03.01.2025" cannot be read/)).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'Next' })).toBeDisabled()
  await page.getByLabelText('Dates are written as').selectOptions('dd.MM.yyyy')
  await page.getByLabelText('Decimal sign').selectOptions('.')
  await page.getByRole('button', { name: 'Next' }).click()

  await page.getByRole('radio', { name: /An event/ }).click()
  await page.getByLabelText('Event type').selectOptions('payment')
  // The columns with the names of the properties are chosen
  await expect.element(page.getByLabelText(/^Amount/)).toHaveValue('column:Amount')
  await expect.element(page.getByLabelText(/^Time/)).toHaveValue('column:Date')
  await expect.element(page.getByText('The events are not linked to anything yet', { exact: false })).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'Next' })).toBeDisabled()

  await page.getByLabelText(/^Payer/).selectOptions('#ask')
  await expect.element(page.getByRole('button', { name: 'Next' })).toBeDisabled()
  await page.getByLabelText('The question').fill('Which account?')
  await page.getByRole('button', { name: 'Next' }).click()

  await page.getByRole('textbox', { name: 'Which account?' }).fill('999')
  await expect.element(page.getByText('This is added to the chart')).toBeInTheDocument()
  await expect.element(page.getByText('1 row of the file cannot be read')).toBeInTheDocument()

  await expect.element(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await page.getByRole('textbox', { name: 'Name' }).fill('Statement')
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  const own = useImportStore.getState().own
  expect(own).toHaveLength(1)
  expect(own[0]).toMatchObject({
    Name: 'Statement',
    Version: 1,
    Format: { Delimiter: ',', Decimal: '.', Date: 'dd.MM.yyyy', Header: true },
    Event: { TypeId: 'payment', Date: 'Date', Properties: { amount: 'Amount', payee: 'Payee', payer: { Ask: 'Which account?' } } }
  })
  expect(JSON.parse(localStorage.getItem('mla.import.templates') ?? '[]')).toEqual(own)
  expect(useImportStore.getState().template).toEqual(own[0])
})

test('a template for things has a type and the properties that make the id', async () => {
  await setup()
  render(<NewTemplateDialog onClose={() => {}} />)
  await page.getByLabelText('Choose file').upload(new File(['Pnr;Förnamn;Telefon\n19800412-1234;Anna;070-1\n19900101-5678;Berit;070-2\n'], 'people.csv'))
  await page.getByRole('button', { name: 'Next' }).click()

  await page.getByRole('radio', { name: /A thing/ }).click()
  await page.getByLabelText('Type', { exact: true }).selectOptions('person')
  await expect.element(page.getByLabelText(/^Förnamn/)).toHaveValue('column:Förnamn')
  // The first property of the type is not in the file, so nothing is the id yet
  await expect.element(page.getByText('Choose at least one property as the id of Person.')).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'Next' })).toBeDisabled()

  await page.getByLabelText(/^Person-\/samordningsnummer/).selectOptions('column:Pnr')
  await page.getByRole('button', { name: 'Id: Person-/samordningsnummer' }).click()
  await expect.element(page.getByText('The same person when Person-/samordningsnummer are written the same way.')).toBeInTheDocument()
  await expect.element(page.getByText('Telefon', { exact: true })).toBeInTheDocument()
  await page.getByRole('button', { name: 'Next' }).click()

  await expect.element(page.getByText('This is added to the chart')).toBeInTheDocument()
  await page.getByRole('textbox', { name: 'Name' }).fill('People')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect(useImportStore.getState().own[0]).toMatchObject({
    Entity: { TypeId: 'person', Id: ['personE1'], Properties: { personE1: 'Pnr', personE2: 'Förnamn' } }
  })
})

test('a template for relations swaps the sides when the relation type goes the other way', async () => {
  await setup()
  render(<NewTemplateDialog onClose={() => {}} />)
  await page.getByLabelText('Choose file').upload(new File(['Pnr;Gatuadress;Postnummer;Från\n19800412-1234;Storgatan 1;111 22;2020-01-01\n'], 'addresses.csv'))
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('radio', { name: /A relation/ }).click()

  const from = page.getByRole('region', { name: 'From' })
  const to = page.getByRole('region', { name: 'To' })
  await expect.element(page.getByLabelText('Relation type')).toBeDisabled()
  await from.getByLabelText('Type', { exact: true }).selectOptions('person')
  await from.getByLabelText(/^Person-\/samordningsnummer/).selectOptions('column:Pnr')
  await from.getByRole('button', { name: 'Id: Person-/samordningsnummer' }).click()
  await to.getByLabelText('Type', { exact: true }).selectOptions('adress')
  await expect.element(page.getByText('Only relation types that may go between Person and Adress.')).toBeInTheDocument()

  await page.getByLabelText('Relation type').selectOptions('LT3')
  await expect.element(page.getByText('The sides have changed places, as Adressrelation goes from Adress to Person.')).toBeInTheDocument()
  // The address is now the side the relation goes from, with the street as its id, and the postal code is added to it
  await expect.element(from.getByLabelText('Type', { exact: true })).toHaveValue('adress')
  await from.getByRole('button', { name: 'Id: Postnummer' }).click()
  await page.getByLabelText('Valid from').selectOptions('column:Från')
  await page.getByRole('button', { name: 'Next' }).click()

  await expect.element(page.getByText('Adressrelation')).toBeInTheDocument()
  await page.getByRole('textbox', { name: 'Name' }).fill('Addresses')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect(useImportStore.getState().own[0]).toMatchObject({
    Link: {
      TypeId: 'LT3',
      DateFrom: 'Från',
      From: { TypeId: 'adress', Id: ['adressE1', 'adressE3'], Properties: { adressE1: 'Gatuadress', adressE3: 'Postnummer' } },
      To: { TypeId: 'person', Id: ['personE1'], Properties: { personE1: 'Pnr' } }
    }
  })
})

test('closing in the middle asks first', async () => {
  await setup()
  let closed = false
  render(<NewTemplateDialog onClose={() => { closed = true }} />)
  await page.getByLabelText('Choose file').upload(sample)
  await expect.element(page.getByText('statement.csv')).toBeInTheDocument()

  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect.element(page.getByRole('button', { name: 'Continue with the template' })).toHaveFocus()
  await page.getByRole('button', { name: 'Continue with the template' }).click()
  expect(closed).toBe(false)

  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Close without saving' }).click()
  expect(closed).toBe(true)
})

test('the import has New template, and own templates, unless the configuration leaves them out', async () => {
  await setup()
  useImportStore.getState().saveTemplate({ Id: 'own', Name: 'Mine', Description: 'Made here', Version: 1, Format: { Type: 'csv', Delimiter: ';', Encoding: 'utf-8', Header: true, Decimal: ',', Date: 'yyyy-MM-dd' }, Event: { TypeId: 'payment', Date: 'Date', Properties: {} } })
  const { unmount } = render(<TemplateImportTool />)
  await expect.element(page.getByRole('radio', { name: /Mine/ }).getByText('Own', { exact: true })).toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: 'New template…' })).toBeInTheDocument()
  unmount()

  await setup(config => { config.Menu = { Archive: { ImportTemplates: false } } })
  render(<TemplateImportTool />)
  await expect.element(page.getByRole('radio', { name: /Mine/ })).toBeInTheDocument()
  expect(page.getByRole('button', { name: 'New template…' }).query()).toBeNull()
})
