// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { page } from 'vitest/browser'
import React from 'react'
import { initServices } from '../../test-utils/setup'
import ArchiveMenu from './ArchiveMenu'
import ExtensionsMenu from './ExtensionsMenu'

afterEach(() => {
  cleanup()
})

// The menus with these imports in the configuration
async function renderMenus (imports: Array<Record<string, string>>) {
  await initServices(config => {
    (config.Integrations as Record<string, unknown>).Import = imports
  })
  render(<div><ArchiveMenu /><ExtensionsMenu /></div>)
}

// One import that MLA reads itself, and one that a plugin reads
const own = { Id: 'own', Name: 'MLA file', Description: 'A file saved by MLA', Icon: 'upload_file' }
const plugin = { Id: 'plugin', Name: 'Plugin import', Description: 'Read by a plugin', Icon: 'extension', TransformFunction: 'plugin_import' }

test('an import made by a plugin is in Extensions and not in Archive, which has the import with templates', async () => {
  await renderMenus([own, plugin])

  const archive = page.getByRole('button', { name: 'Archive' })
  await expect.element(archive).toBeInTheDocument()
  await archive.click()
  await expect.element(page.getByRole('menuitem', { name: 'Import…' })).toBeInTheDocument()
  expect(page.getByRole('menuitem', { name: 'Plugin import' }).query()).toBeNull()
  await archive.click()

  const extensions = page.getByRole('button', { name: 'Extensions' })
  await extensions.click()
  await expect.element(page.getByRole('menuitem', { name: 'Plugin import' })).toBeInTheDocument()
  expect(page.getByRole('menuitem', { name: 'MLA file' }).query()).toBeNull()
})

test('there is no Extensions when no plugin adds anything', async () => {
  await renderMenus([own])

  await expect.element(page.getByRole('button', { name: 'Archive' })).toBeInTheDocument()
  expect(page.getByRole('button', { name: 'Extensions' }).query()).toBeNull()
})
