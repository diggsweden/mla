// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import viewService from '../../services/viewService'
import { initServices } from '../../test-utils/setup'
import IconPicker from './IconPicker'

beforeAll(async () => {
  await initServices()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the icons to choose from', () => {
  test('are searched, with the names that have the word itself first', async () => {
    const onSelect = vi.fn()
    const screen = await render(<IconPicker onSelect={onSelect} />)
    await screen.getByRole('searchbox').fill('car')
    const first = screen.getByRole('option').first()
    await expect.element(first).toHaveAttribute('title', expect.stringMatching(/(^| )car( |$)/))
    await first.click()
    expect(onSelect).toHaveBeenCalledWith(expect.stringMatching(/(^|_)car(_|$)/))
  })

  test('mark the one that is chosen, and can be reset to the icon of the type', async () => {
    const onSelect = vi.fn()
    const screen = await render(<IconPicker selected="directions_car" ruled={1} onSelect={onSelect} />)
    await screen.getByRole('searchbox').fill('directions car')
    await expect.element(screen.getByRole('option', { name: 'directions car', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect.element(screen.getByText('A rule decides the icon, so the choice is not seen')).toBeVisible()
    await screen.getByRole('button', { name: 'Reset icon' }).click()
    expect(onSelect).toHaveBeenCalledWith(undefined)
  })

  test('are those of the configuration until something is searched', async () => {
    vi.spyOn(viewService, 'getTheme').mockReturnValue({ ...viewService.getTheme(), CustomIconPicklist: ['home', 'flight'] })
    const screen = await render(<IconPicker onSelect={vi.fn()} />)
    await expect.element(screen.getByText('Quick picks')).toBeVisible()
    expect(screen.getByRole('option').elements().map(e => e.getAttribute('title'))).toEqual(['home', 'flight'])
    await expect.element(screen.getByText(/^Showing 2 of [\d,]+ icons/)).toBeVisible()

    await screen.getByRole('searchbox').fill('car')
    expect(screen.getByText('Quick picks').elements()).toHaveLength(0)
    await expect.element(screen.getByRole('option').first()).toHaveAttribute('title', expect.stringMatching(/(^| )car( |$)/))
    await expect.element(screen.getByText(/^Showing \d+ of \d+ matches/)).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Reset icon' })).toBeVisible()
  })
})
