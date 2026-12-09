// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { t } from 'i18next'
import type { IImportEntity, IImportTemplate } from '../../interfaces/configuration'
import configService from '../../services/configurationService'

// The templates made in this browser, kept in the same form as the templates of the configuration
const KEY = 'mla.import.templates'

export function loadOwnTemplates (): IImportTemplate[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter((x): x is IImportTemplate => typeof x === 'object' && x != null && 'Id' in x && 'Format' in x) : []
  } catch {
    return []
  }
}

export function storeOwnTemplates (templates: IImportTemplate[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(templates))
  } catch {
    // The templates are kept for this visit when the browser does not keep them
  }
}

export function templateFile (template: IImportTemplate): string {
  return JSON.stringify(template, null, 2)
}

// A template read from a file: one that this version of MLA can read, for the types of this configuration
export function checkTemplate (text: string): { template: IImportTemplate } | { reason: string } {
  let read: unknown
  try {
    read = JSON.parse(text)
  } catch {
    return { reason: t('template file not a template') }
  }
  if (typeof read !== 'object' || read == null || !('Format' in read) || !('Name' in read)) {
    return { reason: t('template file not a template') }
  }
  const template = read as IImportTemplate
  if (template.Version !== 1) {
    return { reason: t('template file version', { version: String(template.Version) }) }
  }
  if (template.Format?.Type !== 'csv' || [template.Entity, template.Link, template.Event].filter(x => x != null).length !== 1) {
    return { reason: t('template file not a template') }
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
  return { template }
}
