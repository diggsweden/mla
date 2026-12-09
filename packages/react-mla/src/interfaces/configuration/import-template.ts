// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

// Where a value comes from: a column of the file by its name, a fixed value, or a question the user answers once per file.
// Without a header row the columns are named by their number, counted from 1
type ImportSource = string | { Value: string } | { Ask: string, Help?: string }

// How the file is written. Type says what kind of file it is, so that more kinds can be read later
interface IImportFormat {
  Type: 'csv'
  Delimiter: string
  Encoding: string
  Header: boolean
  Decimal: ',' | '.'
  // A format of luxon, e.g. yyyy-MM-dd HH:mm
  Date: string
}

// A thing on each row, or on each side of a relation. Id lists the properties that together are its id
interface IImportEntity {
  TypeId: string
  Id: string[]
  Properties: Record<string, ImportSource>
}

interface IImportLink {
  TypeId: string
  Properties: Record<string, ImportSource>
  DateFrom?: ImportSource
  DateTo?: ImportSource
  From: IImportEntity
  To: IImportEntity
}

// The entities and links of an event come from its type in the configuration
interface IImportEvent {
  TypeId: string
  Date: ImportSource
  Properties: Record<string, ImportSource>
}

// How a file is read into the chart. A row is one of an entity, a link or an event
interface IImportTemplate {
  Id: string
  Name: string
  Description: string
  Icon?: string
  Version: 1
  Format: IImportFormat
  Entity?: IImportEntity
  Link?: IImportLink
  Event?: IImportEvent
}

interface IImportConfigurationSection {
  Templates?: IImportTemplate[]
}

export type {
  ImportSource,
  IImportFormat,
  IImportEntity,
  IImportLink,
  IImportEvent,
  IImportTemplate,
  IImportConfigurationSection
}
