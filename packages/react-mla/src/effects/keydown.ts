// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { type RefObject, useEffect } from 'react'

// Calls the callback when one of the keys is pressed in the element, except when typing in an input. Control is Ctrl or ⌘.
// With fromBody also when nothing has the focus, as after a dialog that was opened from a menu that is no longer there
export default function useKeyDown (callback: () => void, ref: RefObject<HTMLElement | null>, keys: string[], requireControl?: boolean, fromBody?: boolean) {
  useEffect(() => {
    const element = ref.current
    if (element == null) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const wasAnyKeyPressed = keys.some((key) => event.key === key || event.code === key)
      if (wasAnyKeyPressed && (!requireControl || event.ctrlKey || event.metaKey) && (event.target as HTMLElement | null)?.tagName !== 'INPUT') {
        event.preventDefault()
        event.stopPropagation()
        callback()
      }
    }

    const onBodyKeyDown = (event: KeyboardEvent) => {
      if (event.target === document.body) {
        onKeyDown(event)
      }
    }

    element.addEventListener('keydown', onKeyDown)
    if (fromBody) {
      document.addEventListener('keydown', onBodyKeyDown)
    }
    return () => {
      element.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('keydown', onBodyKeyDown)
    }
  }, [callback, keys, ref, requireControl, fromBody])
}
