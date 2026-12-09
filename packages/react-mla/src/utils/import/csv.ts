// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

// A record of the file and the line it starts on, counted from 1 as an editor counts them
export interface CsvRecord {
  line: number
  cells: string[]
}

// Reads a CSV text with the delimiter the user chose. A value in quotes may hold the delimiter, line breaks and quotes
// written twice. Empty lines are left out
export function parseCsv (text: string, delimiter: string): CsvRecord[] {
  const records: CsvRecord[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  // Something has been read on the record, so that an empty line is not taken for a record with one empty value
  let any = false

  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text

  const endRecord = () => {
    cells.push(cell)
    if (any || cells.length > 1) {
      records.push({ line: start, cells })
    }
    cells = []
    cell = ''
    any = false
  }

  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        if (c === '\n') {
          line++
        }
        cell += c
      }
    } else if (c === '"' && cell === '') {
      quoted = true
      any = true
    } else if (s.startsWith(delimiter, i)) {
      cells.push(cell)
      cell = ''
      any = true
      i += delimiter.length - 1
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') {
        i++
      }
      endRecord()
      line++
      start = line
    } else {
      cell += c
      any = true
    }
  }

  if (any || cell !== '' || cells.length > 0) {
    endRecord()
  }

  return records
}
