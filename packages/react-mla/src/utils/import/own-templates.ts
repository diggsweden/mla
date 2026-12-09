// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { t } from 'i18next'
import type { IImportEntity, IImportTemplate, IPropertyConfiguration } from '../../interfaces/configuration'
import configService from '../../services/configurationService'

// The templates made in this browser, kept in the same form as the templates of the configuration
const KEY = 'mla.import.templates'

// What a template is for. It is said only in a file, as the templates of the configuration and of the browser are kept apart
export type TemplateKind = 'import' | 'export'

// The templates kept in the browser under a key, those of the import or of the export
export function loadTemplates<T> (key: string): T[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter((x): x is T => typeof x === 'object' && x != null && 'Id' in x && 'Format' in x) : []
  } catch {
    return []
  }
}

export function storeTemplates (key: string, templates: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(templates))
  } catch {
    // The templates are kept for this visit when the browser does not keep them
  }
}

export function loadOwnTemplates (): IImportTemplate[] {
  return loadTemplates<IImportTemplate>(KEY)
}

export function storeOwnTemplates (templates: IImportTemplate[]) {
  storeTemplates(KEY, templates)
}

// A template as a file, which says what it is for, so that a template of the export is not read in as one of the import
export function templateFile (template: object, kind: TemplateKind = 'import'): string {
  return JSON.stringify({ Kind: kind, ...template }, null, 2)
}

// A template read from a file without its Kind, or why it is not one of this kind. A file saved before Kind was written is
// known by its parts: only a template of the export has Columns
export function readTemplateFile (text: string, kind: TemplateKind): { read: Record<string, unknown> } | { reason: string } {
  let read: unknown
  try {
    read = JSON.parse(text)
  } catch {
    return { reason: t('template file not a template', { context: kind }) }
  }
  if (typeof read !== 'object' || read == null || Array.isArray(read) || !('Format' in read) || !('Name' in read)) {
    return { reason: t('template file not a template', { context: kind }) }
  }
  const { Kind, ...rest } = read as Record<string, unknown>
  const columns = JSON.stringify([rest.Entity, rest.Link]).includes('"Columns"')
  const other = Kind != null ? Kind !== kind : columns !== (kind === 'export')
  if (other) {
    return { reason: t('template file other kind', { context: kind }) }
  }
  if (rest.Version !== 1) {
    return { reason: t('template file version', { version: String(rest.Version) }) }
  }
  return { read: rest }
}

// A template read from a file: one that this version of MLA can read, for the types of this configuration
export function checkTemplate (text: string): { template: IImportTemplate } | { reason: string } {
  const file = readTemplateFile(text, 'import')
  if ('reason' in file) {
    return file
  }
  const template = file.read as unknown as IImportTemplate
  if (template.Format?.Type !== 'csv' || [template.Entity, template.Link, template.Event].filter(x => x != null).length !== 1) {
    return { reason: t('template file not a template', { context: 'import' }) }
  }

  const entity = (e: IImportEntity | undefined) => e != null && configService.getEntityConfiguration(e.TypeId) == null ? [e.TypeId] : []
  const unknown = [
    ...entity(template.Entity),
    ...entity(template.Link?.From),
    ...entity(template.Link?.To),
    ...(template.Link != null && configService.getLinkConfiguration(template.Link.TypeId) == null ? [template.Link.TypeId] : []),
    ...(template.Event != null && configService.getEventConfiguration(template.Event.TypeId) == null ? [template.Event.TypeId] : [])
  ]
  if (unknown.length > 0) {
    return { reason: t('template file unknown types', { name: template.Name, types: unknown.join(', ') }) }
  }

  // The properties it fills in, and those an entity is known by, are those of its type
  const missing = (properties: string[], config: { Properties: IPropertyConfiguration[] } | undefined) =>
    properties.filter(x => !(config?.Properties.some(p => p.TypeId === x) ?? false))
  const ofEntity = (e: IImportEntity | undefined) => e == null ? [] : missing([...e.Id, ...Object.keys(e.Properties)], configService.getEntityConfiguration(e.TypeId))
  const properties = [...new Set([
    ...ofEntity(template.Entity),
    ...ofEntity(template.Link?.From),
    ...ofEntity(template.Link?.To),
    ...(template.Link != null ? missing(Object.keys(template.Link.Properties), configService.getLinkConfiguration(template.Link.TypeId)) : []),
    ...(template.Event != null ? missing(Object.keys(template.Event.Properties), configService.getEventConfiguration(template.Event.TypeId)) : [])
  ])]
  if (properties.length > 0) {
    return { reason: t('template file unknown properties', { name: template.Name, properties: properties.join(', ') }) }
  }
  return { template }
}
