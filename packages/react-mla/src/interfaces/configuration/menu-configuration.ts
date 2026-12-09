// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

interface IMenuConfiguration {
  Start?: IStartMenuConfiguration
  Archive?: IArchiveMenuConfiguration
  Extensions?: IExtensionsMenuConfiguration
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

// Import false leaves out the imports that MLA reads itself, the imports made by a plugin are in Tillägg
interface IArchiveMenuConfiguration {
  Show?: boolean
  Import?: boolean
}

// What the plugins add, as an import with a TransformFunction. Show false leaves out the menu
interface IExtensionsMenuConfiguration {
  Show?: boolean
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
  IExtensionsMenuConfiguration,
  ISearchMenuConfiguration,
  IDrawMenuConfiguration
}
