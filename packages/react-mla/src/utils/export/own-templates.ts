// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { t } from 'i18next'
import type { IExportColumn, IExportTemplate } from '../../interfaces/configuration'
import configService from '../../services/configurationService'
import { loadTemplates, readTemplateFile, storeTemplates } from '../import/own-templates'
import { MLA_COLUMNS } from './build'

// The export templates made in this browser, next to those of the import
const KEY = 'mla.export.templates'

export function loadOwnExportTemplates (): IExportTemplate[] {
  return loadTemplates<IExportTemplate>(KEY)
}

export function storeOwnExportTemplates (templates: IExportTemplate[]) {
  storeTemplates(KEY, templates)
}

// An export template read from a file: one that this version of MLA can write, for the types and properties of this configuration
export function checkExportTemplate (text: string): { template: IExportTemplate } | { reason: string } {
  const file = readTemplateFile(text, 'export')
  if ('reason' in file) {
    return file
  }
  const template = file.read as unknown as IExportTemplate
  const notOne = (template.Entity != null) === (template.Link != null)
  const columns = (x: { Columns?: unknown } | undefined) => x == null || Array.isArray(x.Columns)
  if (template.Format?.Type !== 'csv' || notOne || !columns(template.Entity) || !columns(template.Link) ||
    (template.Link != null && (!columns(template.Link.From) || !columns(template.Link.To)))) {
    return { reason: t('template file not a template', { context: 'export' }) }
  }

  const typeId = template.Entity?.TypeId ?? template.Link?.TypeId ?? ''
  const config = template.Entity != null ? configService.getEntityConfiguration(typeId) : configService.getLinkConfiguration(typeId)
  if (config == null) {
    return { reason: t('template file unknown types', { name: template.Name, types: typeId }) }
  }
  // The columns of the type itself are its properties; those of the ends of a relation may be of any entity type
  const known = (x: IExportColumn) => (MLA_COLUMNS as readonly string[]).includes(x.Value) || config.Properties.some(p => p.TypeId === x.Value)
  const unknown = (template.Entity ?? template.Link)?.Columns.filter(x => !known(x)).map(x => x.Value) ?? []
  if (unknown.length > 0) {
    return { reason: t('template file unknown properties', { name: template.Name, properties: unknown.join(', ') }) }
  }
  return { template }
}
