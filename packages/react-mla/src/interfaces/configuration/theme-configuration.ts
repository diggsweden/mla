// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

interface IThemeConfiguration {
  Primary: string
  Secondary: string
  Icon: string
  CustomIconColorPicklist?: IColor[]
  CustomContourColorPicklist?: IColor[]
  // The icons offered first when the icon of an entity is chosen, by their names in the library
  CustomIconPicklist?: string[]
}

interface IColor {
  Name: string
  Color: string
}

export type {
  IColor
}

export type {
  IThemeConfiguration
}
