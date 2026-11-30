// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { IChartBase } from './base'

interface IEntity extends IChartBase {
  PosX?: number
  PosY?: number
  Coordinates?: { lat: number, lng: number }
  MarkIcon?: string
  // The icon the user chose in place of the one of the type. A rule of the view still decides over it
  Icon?: string
  ShowOnMap?: boolean
}

export type {
  IEntity
}
