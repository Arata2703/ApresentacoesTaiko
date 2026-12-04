import type { Presentation } from '../domain/presentation/model'
import { importPresentation, serializePresentation } from './presentationFile'
import {
  readPresentationCache,
  savePresentationCache,
} from './presentationCache'

export const libraryKey = 'taiko-presentation-library-v1'
export interface LibraryEntry {
  presentation: Presentation
  mapId: string | null
}
export interface LibraryState {
  entries: readonly LibraryEntry[]
  activeId: string | null
}
export interface LibrarySnapshot {
  state: LibraryState
  raw: string | null
  error: string
  recoverable: boolean
}

function entry(value: unknown): LibraryEntry {
  if (
    !value ||
    typeof value !== 'object' ||
    !('file' in value) ||
    typeof value.file !== 'string'
  )
    throw new Error()
  const result = importPresentation(value.file)
  if (result.status !== 'valid') throw new Error()
  const mapId =
    'mapId' in value && typeof value.mapId === 'string' ? value.mapId : null
  return { presentation: result.presentation, mapId }
}

export function readLibrary(): LibrarySnapshot {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(libraryKey)
    if (raw === null) {
      const legacy = readPresentationCache()
      return {
        state: {
          entries: legacy.data ? [legacy.data] : [],
          activeId: legacy.data?.presentation.id ?? null,
        },
        raw,
        error: legacy.error,
        recoverable: true,
      }
    }
    const data = JSON.parse(raw)
    if (
      data?.version !== 1 ||
      !Array.isArray(data.entries) ||
      !(data.activeId === null || typeof data.activeId === 'string')
    )
      throw new Error()
    const entries: LibraryEntry[] = data.entries.map(entry)
    const ids = entries.map((item) => item.presentation.id)
    if (
      new Set(ids).size !== ids.length ||
      (data.activeId !== null && !ids.includes(data.activeId))
    )
      throw new Error()
    return {
      state: { entries, activeId: data.activeId },
      raw,
      error: '',
      recoverable: false,
    }
  } catch {
    return {
      state: { entries: [], activeId: null },
      raw,
      recoverable: false,
      error:
        'Não foi possível abrir a biblioteca local. Os dados existentes foram preservados. Recarregue após verificar o armazenamento do navegador.',
    }
  }
}

/** A single setItem makes project operations atomic; no old data is removed first. */
export function writeLibrary(
  snapshot: LibrarySnapshot,
  state: LibraryState,
): LibrarySnapshot {
  if (snapshot.error) throw new Error(snapshot.error)
  const ids = state.entries.map((item) => item.presentation.id)
  if (
    new Set(ids).size !== ids.length ||
    (state.activeId !== null && !ids.includes(state.activeId))
  )
    throw new Error('Biblioteca inconsistente.')
  const raw = JSON.stringify({
    version: 1,
    activeId: state.activeId,
    entries: state.entries.map((item) => ({
      file: serializePresentation(item.presentation),
      mapId: item.mapId,
    })),
  })
  try {
    if (localStorage.getItem(libraryKey) !== snapshot.raw)
      throw new Error('conflict')
  } catch {
    throw new Error(
      'A biblioteca foi alterada em outra aba ou não está acessível. Baixe a apresentação aberta e recarregue antes de trocar de projeto.',
    )
  }
  try {
    localStorage.setItem(libraryKey, raw)
  } catch {
    throw new Error(
      'Não foi possível salvar a biblioteca no navegador. Baixe a apresentação aberta antes de continuar. Os projetos salvos foram preservados.',
    )
  }
  const active = state.entries.find(
    (item) => item.presentation.id === state.activeId,
  )
  // Preserve the old cache API as a best-effort backup; the library is authoritative.
  if (active) savePresentationCache(active.presentation, active.mapId)
  return { state, raw, error: '', recoverable: false }
}
