import { expect, it, vi } from 'vitest'
import { libraryKey, readLibrary, writeLibrary } from './presentationLibrary'
import {
  presentationCacheKey,
  savePresentationCache,
} from './presentationCache'
import { serializePresentation } from './presentationFile'
import { presentationFixture } from '../test/presentationFixture'

const p = presentationFixture()
it('migra a cópia única e restaura a biblioteca, mantendo o mapa aberto e a fonte até gravar', () => {
  expect(readLibrary().state.entries).toEqual([])
  savePresentationCache(p, 'a')
  const legacy = localStorage.getItem(presentationCacheKey)
  const loaded = readLibrary()
  expect(loaded.state).toEqual({
    entries: [{ presentation: p, mapId: 'a' }],
    activeId: p.id,
  })
  expect(localStorage.getItem(libraryKey)).toBeNull()
  expect(localStorage.getItem(presentationCacheKey)).toBe(legacy)
  writeLibrary(loaded, loaded.state)
  expect(readLibrary().state).toEqual(loaded.state)
  const empty = writeLibrary(readLibrary(), { entries: [], activeId: null })
  expect(readLibrary().state).toEqual(empty.state)
  expect(localStorage.getItem(presentationCacheKey)).toBe(legacy)
  const encoded = {
    version: 1,
    entries: [{ file: serializePresentation(p), mapId: 42 }],
    activeId: null,
  }
  localStorage.setItem(libraryKey, JSON.stringify(encoded))
  expect(readLibrary().state.entries[0]!.mapId).toBeNull()
})

it.each([
  'invalid',
  'null',
  'version',
  'entries',
  'active',
  'missing',
  'duplicate',
  'entry',
  'file',
  'format',
] as const)('preserva uma biblioteca inválida: %s', (kind) => {
  const item = { file: serializePresentation(p), mapId: null }
  const values = {
    invalid: 'invalid',
    null: 'null',
    version: JSON.stringify({ version: 99, entries: [] }),
    entries: JSON.stringify({ version: 1, entries: {}, activeId: null }),
    active: JSON.stringify({ version: 1, entries: [], activeId: 5 }),
    missing: JSON.stringify({ version: 1, entries: [], activeId: 'absent' }),
    duplicate: JSON.stringify({
      version: 1,
      entries: [item, item],
      activeId: null,
    }),
    entry: JSON.stringify({ version: 1, entries: [null], activeId: null }),
    file: JSON.stringify({
      version: 1,
      entries: [{ file: 5 }],
      activeId: null,
    }),
    format: JSON.stringify({
      version: 1,
      entries: [{ file: '{}' }],
      activeId: null,
    }),
  }
  localStorage.setItem(libraryKey, values[kind])
  const snapshot = readLibrary()
  expect(snapshot.error).toContain('preservados')
  expect(() => writeLibrary(snapshot, { entries: [], activeId: null })).toThrow(
    'preservados',
  )
  expect(localStorage.getItem(libraryKey)).toBe(values[kind])
})

it('recusa estado inconsistente, conflito entre abas e quota sem substituir os projetos salvos', () => {
  const initial = readLibrary()
  const state = { entries: [{ presentation: p, mapId: 'a' }], activeId: p.id }
  expect(() =>
    writeLibrary(initial, {
      entries: [...state.entries, ...state.entries],
      activeId: null,
    }),
  ).toThrow('inconsistente')
  expect(() =>
    writeLibrary(initial, { entries: [], activeId: 'absent' }),
  ).toThrow('inconsistente')
  const saved = writeLibrary(initial, state)
  const raw = localStorage.getItem(libraryKey)
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('quota')
    })
  expect(() => writeLibrary(saved, { entries: [], activeId: null })).toThrow(
    'projetos salvos foram preservados',
  )
  write.mockRestore()
  expect(localStorage.getItem(libraryKey)).toBe(raw)
  localStorage.setItem(libraryKey, raw + ' ')
  expect(() => writeLibrary(saved, state)).toThrow('outra aba')
  expect(localStorage.getItem(libraryKey)).toBe(raw + ' ')
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('unavailable')
  })
  expect(readLibrary().error).toContain('preservados')
  expect(() => writeLibrary(saved, state)).toThrow('não está acessível')
  read.mockRestore()
})
