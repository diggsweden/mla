// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { DateTime } from 'luxon'

export interface ZipEntry {
  name: string
  bytes: Uint8Array
}

let crcTable: number[] | undefined

function crc32 (bytes: Uint8Array): number {
  crcTable ??= Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    return c >>> 0
  })
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

// A zip file of the files as they are, without compression, so that no library is needed. Csv files are small enough.
// The names are marked as UTF-8, and the files get the time when
export function writeZip (entries: ZipEntry[], when: DateTime): Uint8Array<ArrayBuffer> {
  const time = (when.hour << 11) | (when.minute << 5) | Math.floor(when.second / 2)
  const date = ((when.year - 1980) << 9) | (when.month << 5) | when.day
  const encoder = new TextEncoder()

  const local: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const name = encoder.encode(entry.name)
    const crc = crc32(entry.bytes)

    // What the local header and the central directory have in common, from the version needed to the length of the name
    function common (view: DataView, at: number) {
      view.setUint16(at, 20, true)
      view.setUint16(at + 2, 0x0800, true)
      view.setUint16(at + 4, 0, true)
      view.setUint16(at + 6, time, true)
      view.setUint16(at + 8, date, true)
      view.setUint32(at + 10, crc, true)
      view.setUint32(at + 14, entry.bytes.length, true)
      view.setUint32(at + 18, entry.bytes.length, true)
      view.setUint16(at + 22, name.length, true)
    }

    const head = new Uint8Array(30 + name.length)
    const headView = new DataView(head.buffer)
    headView.setUint32(0, 0x04034b50, true)
    common(headView, 4)
    head.set(name, 30)
    local.push(head, entry.bytes)

    const record = new Uint8Array(46 + name.length)
    const recordView = new DataView(record.buffer)
    recordView.setUint32(0, 0x02014b50, true)
    recordView.setUint16(4, 20, true)
    common(recordView, 6)
    recordView.setUint32(42, offset, true)
    record.set(name, 46)
    central.push(record)

    offset += head.length + entry.bytes.length
  }

  const size = central.reduce((sum, x) => sum + x.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, entries.length, true)
  endView.setUint16(10, entries.length, true)
  endView.setUint32(12, size, true)
  endView.setUint32(16, offset, true)

  const parts = [...local, ...central, end]
  const zip = new Uint8Array(offset + size + end.length)
  let at = 0
  for (const part of parts) {
    zip.set(part, at)
    at += part.length
  }
  return zip
}
