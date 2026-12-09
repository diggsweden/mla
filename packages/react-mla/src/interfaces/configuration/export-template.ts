// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

// A column of the file. Value is the TypeId of a property, or $Id, $Label or $Type from MLA. Header is its name in the file
interface IExportColumn {
  Value: string
  Header: string
}

// How the file is written, as in the import. Type says what kind of file it is, so that more kinds can be written later
interface IExportFormat {
  Type: 'csv'
  Delimiter: string
  Encoding: string
  Header: boolean
  Decimal: ',' | '.'
  // A format of luxon, e.g. yyyy-MM-dd HH:mm
  Date: string
}

interface IExportEntity {
  TypeId: string
  Columns: IExportColumn[]
}

// The columns of each side come after the columns of the relation. DateFrom and DateTo are the headers of when it is valid,
// left out when not given
interface IExportLink {
  TypeId: string
  DateFrom?: string
  DateTo?: string
  Columns: IExportColumn[]
  From: { Columns: IExportColumn[] }
  To: { Columns: IExportColumn[] }
}

// Which data of one type of entity or relation is written to a file
interface IExportTemplate {
  Id: string
  Name: string
  Description: string
  Icon?: string
  Version: 1
  Format: IExportFormat
  Entity?: IExportEntity
  Link?: IExportLink
}

interface IExportConfigurationSection {
  Templates?: IExportTemplate[]
}

export type {
  IExportColumn,
  IExportFormat,
  IExportEntity,
  IExportLink,
  IExportTemplate,
  IExportConfigurationSection
}
