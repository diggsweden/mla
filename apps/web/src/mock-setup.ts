// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { delay, http, HttpResponse } from 'msw'
import { setupWorker } from 'msw/browser'

// The services of the demo search demo-database.json, which is written as the answers of MLA are, so that what one service
// finds is linked to what another finds. Everything in it is made up: the personal identity numbers are test numbers from
// Skatteverket, apart from 191212121212 that Skatteverket uses in its examples, and the organisation numbers have a wrong check digit
import database from './demo-database.json'

interface Property { TypeId: string, Value?: unknown }
interface Thing { Id: string, TypeId: string, Properties: Property[] }
interface Link extends Thing { FromEntityId: string, ToEntityId: string }
interface Event extends Thing { Date: string }
interface Answer { Entities: Thing[], Links: Link[], Events: Event[], ErrorMessage?: string }

const entities = database.Entities as Thing[]
const links = database.Links as Link[]
const events = database.Events as Event[]

interface IRequestBody {
  Shape?: { Point?: { lat: number, lng: number } }
  Form?: { Params?: Property[] }
  Entities?: Thing[]
}

const valueOf = (thing: { Properties?: Property[] }, typeId: string) => thing.Properties?.find(p => p.TypeId === typeId)?.Value
const param = (body: IRequestBody, typeId: string) => body.Form?.Params?.find(p => p.TypeId === typeId)?.Value
const digits = (value: unknown) => String(value ?? '').replace(/\D/g, '')

// A personal identity number may be written without the century, and an organisation number with 16 first
function sameNumber (stored: unknown, asked: unknown) {
  const s = digits(stored)
  const a = digits(asked)
  return a !== '' && (s === a || (s.length === 12 && s.slice(2) === a) || (a.length === 12 && a.startsWith('16') && a.slice(2) === s))
}

const NUMBERS: Record<string, string | undefined> = { person: 'personE1', organisation: 'organisationE1' }

// The selected entities that are in the database, also those made in the chart with the same number
function selected (body: IRequestBody) {
  return (body.Entities ?? [])
    .map(asked => {
      const number = NUMBERS[asked.TypeId]
      return entities.find(e => e.TypeId === asked.TypeId && (e.Id === asked.Id || (number != null && sameNumber(valueOf(e, number), valueOf(asked, number)))))
    })
    .filter((e): e is Thing => e != null)
}

// The links of the given types from the entities, and the entities of the given types at their other ends
function follow (from: Thing[], linkTypes: string[], toTypes?: string[]) {
  const ids = new Set(from.map(e => e.Id))
  const found = links.filter(l => linkTypes.includes(l.TypeId) && (ids.has(l.FromEntityId) || ids.has(l.ToEntityId)))
  const other = found.map(l => entities.find(e => e.Id === (ids.has(l.FromEntityId) ? l.ToEntityId : l.FromEntityId)))
    .filter((e): e is Thing => e != null && (toTypes == null || toTypes.includes(e.TypeId)))
  const kept = new Set([...ids, ...other.map(e => e.Id)])
  return { entities: other, links: found.filter(l => kept.has(l.FromEntityId) && kept.has(l.ToEntityId)) }
}

function answer (found: Thing[], foundLinks: Link[] = [], foundEvents: Event[] = []): Answer {
  const unique = <T extends Thing>(items: T[]) => [...new Map(items.map(i => [i.Id, i])).values()]
  return { Entities: unique(found), Links: unique(foundLinks), Events: unique(foundEvents) }
}

function searchPerson (body: IRequestBody): Answer {
  const nr = param(body, 'ST1E1')
  const street = String(param(body, 'ST1E2') ?? '').trim().toLowerCase()
  const born = String(param(body, 'ST1E4') ?? '')
  if (digits(nr) === '' && street === '' && born === '') {
    return answer([])
  }
  const livesOn = (person: Thing) => follow([person], ['LT3'], ['adress']).entities
    .some(a => `${String(valueOf(a, 'adressE1'))} ${String(valueOf(a, 'adressE4'))}`.toLowerCase().includes(street))
  const persons = entities.filter(e => e.TypeId === 'person' &&
    (digits(nr) === '' || sameNumber(valueOf(e, 'personE1'), nr)) &&
    (born === '' || valueOf(e, 'personE4') === born.slice(0, 10)) &&
    (street === '' || livesOn(e)))
  const related = follow(persons, ['LT3', 'LT4'], ['adress', 'fordon'])
  const result = answer([...persons, ...related.entities], related.links)
  return result.Entities.length > 0 ? { ...result, ErrorMessage: 'All data i demon är påhittad' } : result
}

function searchOrganisation (body: IRequestBody): Answer {
  const organisations = entities.filter(e => e.TypeId === 'organisation' && sameNumber(valueOf(e, 'organisationE1'), param(body, 'organisationE1')))
  const related = follow(organisations, ['LT3'], ['adress'])
  return answer([...organisations, ...related.entities], related.links)
}

// What the given links of the selected lead to. The selected are already in the chart, so they are only sent back when asked for
function around (body: IRequestBody, linkTypes: string[], withSelected = false): Answer {
  const from = selected(body)
  const related = follow(from, linkTypes)
  return answer([...(withSelected ? from : []), ...related.entities.filter(e => !from.includes(e))], related.links)
}

// The accounts of a person or an organisation, the transactions to and from them, and the other accounts and their owners
function accounts (body: IRequestBody): Answer {
  const owner = selected(body).slice(0, 1)
  const own = follow(owner, ['LT4'], ['konto']).entities
  const numbers = new Set(own.map(a => valueOf(a, 'kontoE1')))
  const found = events.filter(e => numbers.has(valueOf(e, 'EV1P5')) || numbers.has(valueOf(e, 'EV1P6')))
  const involved = new Set(found.flatMap(e => [valueOf(e, 'EV1P5'), valueOf(e, 'EV1P6')]))
  const all = entities.filter(e => e.TypeId === 'konto' && (numbers.has(valueOf(e, 'kontoE1')) || involved.has(valueOf(e, 'kontoE1'))))
  const owners = follow(all, ['LT4'], ['person', 'organisation'])
  return answer([...all, ...owners.entities.filter(e => !owner.includes(e))], owners.links, found)
}

// The persons and organisations whose numbers are in an uploaded file, which is sent as a data URL
function mentionedIn (body: IRequestBody): Answer {
  const data = String(param(body, 'Dokument') ?? '')
  let text = data
  try {
    text = atob(data.slice(data.indexOf(',') + 1))
  } catch { /* not base64, read as it is */ }
  const written = (text.match(/\d[\d-]{8,}\d/g) ?? []).map(digits)
  return answer(entities.filter(e => {
    const number = NUMBERS[e.TypeId]
    return number != null && written.some(w => sameNumber(valueOf(e, number), w))
  }))
}

// The address of the database that is closest to where the map was clicked
function addressAt (body: IRequestBody): Answer {
  const point = body.Shape?.Point
  if (point == null) {
    return answer([])
  }
  const distance = (e: Thing) => {
    const c = (e as Thing & { Coordinates?: { lat: number, lng: number } }).Coordinates
    return c == null ? Infinity : (c.lat - point.lat) ** 2 + (c.lng - point.lng) ** 2
  }
  const closest = entities.filter(e => e.TypeId === 'adress').sort((a, b) => distance(a) - distance(b))[0]
  return answer(closest != null ? [closest] : [])
}

// Every service answers after a short delay, to look like a real backend
function post (name: string, resolve: (body: IRequestBody) => object) {
  return http.post(`https://fakeurl.testsystem.se/${name}`, async ({ request }) => {
    const body = await request.json() as IRequestBody
    await delay(750)
    return HttpResponse.json(resolve(body))
  })
}

export default async function setupMockApi () {
  const worker = setupWorker(
    post('SokAdress', addressAt),
    post('SokPerson', searchPerson),
    post('SokOrganisation', searchOrganisation),
    // Personuppgifter sends the selected persons back with all their properties
    post('TestData', (body) => around(body, ['relation'], true)),
    post('SokBolagsEngagemang', (body) => around(body, ['LT1'])),
    post('SokKonton', accounts),
    post('fakeUpload', mentionedIn)
  )

  // The worker file is served from the app's base path, and requests to anything else (config, plugins) pass through
  await worker.start({
    serviceWorker: { url: './mockServiceWorker.js' },
    onUnhandledFrame: 'bypass',
    quiet: true
  })
}
