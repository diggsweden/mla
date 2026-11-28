// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

// As it is written on the keyboard of the user, ⌘ on a Mac
export function control (key: string): string {
  return (isMac ? '⌘' : 'Ctrl+') + key
}
