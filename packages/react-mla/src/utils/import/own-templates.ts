// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { IImportTemplate } from '../../interfaces/configuration'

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
