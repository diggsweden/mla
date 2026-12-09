// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

// A value is put within quotes when it holds the delimiter, a quote or a line break, and a quote in it is written as two
export function csvCell (value: string, delimiter = ';'): string {
  if (value.includes(delimiter) || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replaceAll('"', '""')}"`
  }
  return value
}

// The rows of a file, with a line break as Excel writes it
export function writeCsv (rows: string[][], delimiter = ';'): string {
  return rows.map(row => row.map(x => csvCell(x, delimiter)).join(delimiter)).join('\r\n') + '\r\n'
}

// The characters of windows-1252 from 0x80 to 0x9f, where iso-8859-1 has control characters. 0 where there is none
const WINDOWS_1252 = [
  0x20ac, 0, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0, 0x017d, 0,
  0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0, 0x017e, 0x0178
]

// The text as the bytes of a file. UTF-8 is written with a BOM, so that Excel reads å, ä and ö. The browser only writes UTF-8,
// so the one-byte encodings are written here, with ? for a character they do not have
export function encodeText (text: string, encoding = 'utf-8'): Uint8Array<ArrayBuffer> {
  const name = encoding.toLowerCase()
  if (name === 'windows-1252' || name === 'iso-8859-1') {
    const bytes = new Uint8Array(text.length)
    let length = 0
    for (const char of text) {
      const code = char.codePointAt(0) ?? 0x3f
      const special = name === 'windows-1252' ? WINDOWS_1252.indexOf(code) : -1
      const plain = code < 0x80 || (code >= 0xa0 && code <= 0xff) || (name === 'iso-8859-1' && code <= 0xff)
      bytes[length++] = special > -1 ? 0x80 + special : plain ? code : 0x3f
    }
    return bytes.slice(0, length)
  }

  const body = new TextEncoder().encode(text)
  const bytes = new Uint8Array(body.length + 3)
  bytes.set([0xef, 0xbb, 0xbf])
  bytes.set(body, 3)
  return bytes
}
