// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

interface IMenuConfiguration {
  Start?: IStartMenuConfiguration
  Archive?: IArchiveMenuConfiguration
  Search?: ISearchMenuConfiguration
  Draw?: IDrawMenuConfiguration
}

interface IStartMenuConfiguration {
  Create?: boolean
  Undo?: boolean
  // The tools in the context menu that find links
  Tools?: boolean
  // How the selected entities, links and shapes look
  Appearance?: boolean
  ViewAll?: boolean
}

interface IArchiveMenuConfiguration {
  Show?: boolean
  Import?: boolean
}
interface ISearchMenuConfiguration {
  Show?: boolean
}

// Shapes and texts drawn on the chart. Show false leaves out the tools on Start that draw them
interface IDrawMenuConfiguration {
  Show?: boolean
}

export type {
  IMenuConfiguration,
  IStartMenuConfiguration,
  IArchiveMenuConfiguration,
  ISearchMenuConfiguration,
  IDrawMenuConfiguration
}
