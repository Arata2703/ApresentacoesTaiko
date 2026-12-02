import { expect, it } from 'vitest'
import { clonePresentation } from './clonePresentation'
import { presentationIds } from './rules'
import { presentationFixture } from '../../test/presentationFixture'
import { freeze } from '../../test/freeze'
import { createPresentation } from './presentation'
import { addCustomInstrument } from './customInstruments'
import { addMapInstrument } from './maps'
import { createKumi } from './kumi'
import { createIssue } from './issues'
import {
  serializePresentation,
  importPresentation,
} from '../../integrations/presentationFile'
import { iconPng } from '../../test/iconPng'

function fixture() {
  let p = addCustomInstrument(presentationFixture(), {
    id: 'custom',
    name: 'Tambor próprio',
    abbreviation: 'TP',
    kind: 'okedo',
    png: iconPng,
  })
  p = addMapInstrument(p, 'a', 'custom-placement', 'okedo', 'custom')
  p = createKumi(p, 'a', 'kumi', ['drum', 'custom-placement'])
  p = createIssue(
    p,
    'issue',
    {
      title: 'Montagem',
      details: 'Preservar\ntexto',
      mapId: 'a',
      personId: 'ana',
    },
    '2026-11-27T12:00:00.000Z',
  )
  p = createIssue(
    p,
    'no-links',
    { title: 'Sem vínculos', details: '', mapId: null, personId: null },
    '2026-11-27T12:00:00.000Z',
  )
  return {
    ...p,
    includeIssuesInPdf: true,
    issues: [
      ...p.issues!,
      {
        ...p.issues![0]!,
        id: 'removed-links',
        map: { id: 'removed-map', label: 'Música removida' },
        person: { id: 'removed-person', label: 'Integrante removido' },
      },
    ],
  }
}

it('duplica todo o conteúdo com identidades independentes e referências coerentes', () => {
  const source = freeze(fixture())
  let counter = 0
  const { presentation: copy, ids } = clonePresentation(
    source,
    () => `copy-${++counter}`,
    ' Nova versão ',
  )
  expect(copy.title).toBe('Nova versão')
  expect(
    presentationIds(copy).every((id) => !presentationIds(source).includes(id)),
  ).toBe(true)
  expect(new Set(presentationIds(copy)).size).toBe(presentationIds(copy).length)
  expect(importPresentation(serializePresentation(copy))).toMatchObject({
    status: 'valid',
    presentation: copy,
  })
  expect(copy.maps[0]!.kumis![0]!.instrumentIds).toEqual(
    source.maps[0]!.kumis![0]!.instrumentIds.map((id) => ids.get(id)),
  )
  expect(copy.maps[0]!.instruments[1]!.customInstrumentId).toBe(
    copy.customInstruments![0]!.id,
  )
  expect(copy.issues![0]!.map!.id).toBe(copy.maps[0]!.id)
  expect(copy.issues![0]!.person!.id).toBe(copy.people[0]!.id)
  expect(copy.issues![2]!.map!.id).not.toBe('removed-map')
  expect(copy.issues![2]!.person!.id).not.toBe('removed-person')
  expect(copy.issues![0]!.history).toEqual(source.issues![0]!.history)
  expect(copy.issues![0]!.history).not.toBe(source.issues![0]!.history)
  expect(copy.maps[0]!.stage).not.toBe(source.maps[0]!.stage)
  expect(copy.customInstruments![0]!.png).toBe(iconPng)
  expect(copy.materials[0]!.quantity).toBe(source.materials[0]!.quantity)
})

it('duplica apresentações antigas ou vazias sem acrescentar dados inexistentes', () => {
  let id = 0
  const source = presentationFixture()
  const copy = clonePresentation(
    source,
    () => `new-${++id}`,
    source.title,
  ).presentation
  expect(copy.customInstruments).toBeUndefined()
  expect(copy.issues).toBeUndefined()
  expect(copy.maps[0]!.kumis).toBeUndefined()
  expect(
    clonePresentation(
      createPresentation('empty', 'Vazia'),
      () => 'copy',
      'Cópia',
    ).presentation.maps,
  ).toEqual([])
})

it.each(['', ' invalid ', 'show', 'repeated'])(
  'recusa identificadores inválidos ou reutilizados: %j',
  (value) => {
    expect(() => clonePresentation(fixture(), () => value, 'Cópia')).toThrow(
      'novos e únicos',
    )
  },
)
