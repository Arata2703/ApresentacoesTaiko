import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePresentationLibrary } from './usePresentationLibrary'
import { presentationFixture } from '../../test/presentationFixture'
import { createPresentation } from '../../domain/presentation/presentation'
import { libraryKey, readLibrary } from '../../integrations/presentationLibrary'
import {
  presentationCacheKey,
  savePresentationCache,
} from '../../integrations/presentationCache'

const p = presentationFixture()
const current = { presentation: p, mapId: 'a' }
it('mantém projetos separados, cursor por projeto e exclusão sem ressuscitar a última apresentação', () => {
  savePresentationCache(p, 'a')
  const { result } = renderHook(usePresentationLibrary)
  expect(result.current.initialEntry).toEqual(current)
  expect(
    result.current.save(createPresentation('unowned', 'Outra'), null),
  ).toBe('')
  act(() =>
    result.current.flush({
      presentation: createPresentation('unowned', 'Outra'),
      mapId: null,
    }),
  )
  act(() => expect(result.current.save(p, 'b')).toBe(''))
  let second = current as { presentation: typeof p; mapId: string | null }
  act(() => {
    second = result.current.create('Nova', { ...current, mapId: 'b' })
  })
  act(() => result.current.rename(p.id, 'Original renomeada', second))
  act(() =>
    result.current.rename(second.presentation.id, 'Nova renomeada', second),
  )
  act(() => result.current.duplicate(p.id, second))
  act(() => result.current.duplicate(second.presentation.id, second))
  expect(result.current.state.entries).toHaveLength(4)
  expect(result.current.state.entries[2]!.mapId).not.toBe('b')
  expect(result.current.state.entries[3]!.mapId).toBeNull()
  let opened = current as typeof second
  act(() => {
    opened = result.current.open(p.id, second)
  })
  expect(opened.mapId).toBe('b')
  expect(opened.presentation.title).toBe('Original renomeada')
  const copy = result.current.state.entries[2]!
  act(() => result.current.remove(copy.presentation.id, opened))
  expect(result.current.state.activeId).toBe(p.id)
  act(() => result.current.remove(p.id, opened))
  expect(result.current.state.activeId).toBeNull()
  act(() => expect(result.current.save(opened.presentation, 'b')).toBe(''))
  act(() => result.current.flush(opened))
  for (const entry of result.current.state.entries)
    act(() => result.current.remove(entry.presentation.id, opened))
  expect(readLibrary().state).toEqual({ entries: [], activeId: null })
  let imported = current as typeof second
  act(() => {
    imported = result.current.import(p, opened)
  })
  expect(result.current.state.activeId).toBe(imported.presentation.id)
  expect(result.current.state.entries).toHaveLength(1)
})

it('importa sem sobrescrever homônimos ou identidades existentes e permite reabrir backup da ativa', () => {
  const { result } = renderHook(usePresentationLibrary)
  act(() => result.current.save(p, 'a'))
  let copied = current as { presentation: typeof p; mapId: string | null }
  act(() => {
    copied = result.current.import(p, current)
  })
  expect(copied.presentation.id).not.toBe(p.id)
  expect(result.current.state.activeId).toBe(p.id)
  act(() => result.current.import(p, current, true))
  expect(result.current.state.entries).toHaveLength(2)
  act(() => result.current.open(copied.presentation.id, current))
  let another = current as typeof copied
  act(() => {
    another = result.current.import(p, copied, true)
  })
  expect(another.presentation.id).not.toBe(p.id)
  expect(another.presentation.id).not.toBe(copied.presentation.id)
  expect(result.current.state.activeId).toBe(another.presentation.id)
  const second = renderHook(usePresentationLibrary)
  expect(second.result.current.canReplace).toBe(false)
  act(() => second.result.current.recover())
  expect(second.result.current.initialEntry!.presentation.id).toBe(
    another.presentation.id,
  )
})

it.each(['open', 'rename', 'duplicate', 'remove'] as const)(
  'recusa operação em projeto inexistente sem alterar os salvos: %s',
  (operation) => {
    const { result } = renderHook(usePresentationLibrary)
    act(() => result.current.save(p, 'a'))
    const before = localStorage.getItem(libraryKey)
    const actions = {
      open: () => result.current.open('absent', current),
      rename: () => result.current.rename('absent', 'Nome', current),
      duplicate: () => result.current.duplicate('absent', current),
      remove: () => result.current.remove('absent', current),
    }
    expect(actions[operation]).toThrow('não encontrada')
    expect(localStorage.getItem(libraryKey)).toBe(before)
  },
)

it('mantém o estado confirmado quando não consegue gravar e permite tentar novamente', () => {
  const { result } = renderHook(usePresentationLibrary)
  act(() => result.current.save(p, 'a'))
  const before = localStorage.getItem(libraryKey)
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('quota')
    })
  expect(result.current.save({ ...p, title: 'Rascunho' }, 'b')).toContain(
    'Não foi possível salvar',
  )
  expect(() => result.current.create('Outra', current)).toThrow('preservados')
  expect(result.current.state.entries).toHaveLength(1)
  write.mockRestore()
  expect(localStorage.getItem(libraryKey)).toBe(before)
  act(() =>
    expect(result.current.save({ ...p, title: 'Confirmada' }, 'b')).toBe(''),
  )
  expect(readLibrary().state.entries[0]!.presentation.title).toBe('Confirmada')
})

it('exige recuperação explícita da cópia antiga inválida e preserva bibliotecas inválidas', () => {
  localStorage.setItem(presentationCacheKey, 'invalid')
  const first = renderHook(usePresentationLibrary)
  expect(first.result.current.initialError).toContain('preservada')
  expect(first.result.current.save(p, 'a')).toContain('preservada')
  act(() => first.result.current.recover())
  act(() => expect(first.result.current.save(p, 'a')).toBe(''))
  first.unmount()
  localStorage.setItem(libraryKey, 'invalid library')
  const broken = renderHook(usePresentationLibrary)
  expect(broken.result.current.initiallyEmpty).toBe(true)
  act(() => broken.result.current.recover())
  expect(() => broken.result.current.flush(current)).toThrow('preservados')
  expect(localStorage.getItem(libraryKey)).toBe('invalid library')
})
