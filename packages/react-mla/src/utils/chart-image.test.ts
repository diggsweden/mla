// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { describe, expect, test } from 'vitest'
import { imageSize } from './chart-image'

describe('the size of a picture', () => {
  test('is the area times the pixels per unit of the chart', () => {
    expect(imageSize({ left: -100, top: 0, right: 300, bottom: 250 }, 2)).toEqual({ width: 800, height: 500 })
  })

  test('is made smaller, with the same proportions, when it would be larger than the browsers draw', () => {
    expect(imageSize({ left: 0, top: 0, right: 4000, bottom: 1000 }, 4)).toEqual({ width: 8000, height: 2000 })
  })
})
