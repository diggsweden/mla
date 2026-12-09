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

// Import false leaves out the import. ImportTemplates false leaves out making and reading in templates of its own, so that
// only the templates of the configuration are used. The imports made by a plugin are in Tillägg.
// Export and ExportTemplates do the same for the export
interface IArchiveMenuConfiguration {
  Show?: boolean
  Import?: boolean
  ImportTemplates?: boolean
  Export?: boolean
  ExportTemplates?: boolean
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
