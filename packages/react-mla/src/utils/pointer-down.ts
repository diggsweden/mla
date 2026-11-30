// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

let installed = false

// Safari sends no pointerdown for the first press after something was dragged and dropped, only a mousedown, while
// the pointermove and pointerup that follow come as usual. vis-network and the shapes of the chart listen for the
// pointerdown, and missed that press. A mousedown without a pointerdown before it is therefore sent on as one
export function restoreMissingPointerDown () {
  if (installed) {
    return
  }
  installed = true
  let pointer = false
  document.addEventListener('pointerdown', () => { pointer = true }, true)
  // A pointerdown that is cancelled is followed by no mousedown, so the next press starts anew when this one ends
  window.addEventListener('pointerup', () => { pointer = false }, true)
  document.addEventListener('mousedown', (e) => {
    if (!pointer && e.isTrusted) {
      const taken = e.target?.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: e.clientX,
        clientY: e.clientY,
        screenX: e.screenX,
        screenY: e.screenY,
        button: e.button,
        buttons: e.buttons,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true
      })) === false
      // A pointerdown that is cancelled has no mousedown after it, so the one that came first goes no further, and
      // does not start the rectangle that selects
      if (taken) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    pointer = false
  }, true)
}
