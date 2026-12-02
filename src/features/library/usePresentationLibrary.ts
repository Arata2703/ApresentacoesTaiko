import { useCallback, useRef, useState } from 'react'
import {
  readLibrary,
  writeLibrary,
  type LibraryEntry,
  type LibraryState,
} from '../../integrations/presentationLibrary'
import { clonePresentation } from '../../domain/presentation/clonePresentation'
import {
  createPresentation,
  renamePresentation,
} from '../../domain/presentation/presentation'
import type { Presentation } from '../../domain/presentation/model'

export function usePresentationLibrary() {
  const [initial] = useState(readLibrary)
  const snapshot = useRef(initial)
  const [state, setState] = useState(initial.state)
  const commit = useCallback((next: LibraryState) => {
    snapshot.current = writeLibrary(snapshot.current, next)
    setState(next)
  }, [])
  function withCurrent(current: LibraryEntry): LibraryState {
    const previous = snapshot.current
    const p = current.presentation
    if (
      previous.state.activeId !== p.id &&
      (previous.raw !== null || previous.state.entries.length)
    )
      return previous.state
    const exists = previous.state.entries.some(
      (item) => item.presentation.id === p.id,
    )
    return {
      ...previous.state,
      activeId: p.id,
      entries: exists
        ? previous.state.entries.map((item) =>
            item.presentation.id === p.id ? current : item,
          )
        : [...previous.state.entries, current],
    }
  }
  const save = useCallback(
    (p: Presentation, mapId: string | null) => {
      const previous = snapshot.current
      if (
        previous.state.activeId !== p.id &&
        (previous.raw !== null || previous.state.entries.length)
      )
        return ''
      try {
        const entry = { presentation: p, mapId }
        const exists = previous.state.entries.some(
          (item) => item.presentation.id === p.id,
        )
        commit({
          ...previous.state,
          activeId: p.id,
          entries: exists
            ? previous.state.entries.map((item) =>
                item.presentation.id === p.id ? entry : item,
              )
            : [...previous.state.entries, entry],
        })
        return ''
      } catch (error) {
        return (error as Error).message
      }
    },
    [commit],
  )
  function transform(
    current: LibraryEntry,
    change: (next: LibraryState) => LibraryState,
  ) {
    const next = change(withCurrent(current))
    commit(next)
    return next
  }
  function find(next: LibraryState, id: string) {
    const item = next.entries.find((entry) => entry.presentation.id === id)
    if (!item) throw new Error('Apresentação não encontrada na biblioteca.')
    return item
  }
  return {
    state,
    initialError: initial.error,
    canReplace: initial.recoverable,
    initialEntry:
      initial.state.entries.find(
        (item) => item.presentation.id === initial.state.activeId,
      ) ?? null,
    initiallyEmpty: initial.raw !== null && initial.state.activeId === null,
    save,
    recover: () => {
      if (initial.recoverable)
        snapshot.current = { ...snapshot.current, error: '' }
    },
    flush: (current: LibraryEntry) => commit(withCurrent(current)),
    open: (id: string, current: LibraryEntry) => {
      const next = transform(current, (state) => {
        find(state, id)
        return { ...state, activeId: id }
      })
      return find(next, id)
    },
    create: (name: string, current: LibraryEntry) => {
      const entry = {
        presentation: createPresentation(crypto.randomUUID(), name),
        mapId: null,
      }
      transform(current, (state) => ({
        entries: [...state.entries, entry],
        activeId: entry.presentation.id,
      }))
      return entry
    },
    rename: (id: string, name: string, current: LibraryEntry) => {
      transform(current, (state) => {
        find(state, id)
        return {
          ...state,
          entries: state.entries.map((entry) =>
            entry.presentation.id === id
              ? {
                  ...entry,
                  presentation: renamePresentation(entry.presentation, name),
                }
              : entry,
          ),
        }
      })
    },
    duplicate: (id: string, current: LibraryEntry) => {
      transform(current, (state) => {
        const source = find(state, id)
        const copy = clonePresentation(
          source.presentation,
          () => crypto.randomUUID(),
          source.presentation.title.slice(0, 72) + ' — cópia',
        )
        return {
          ...state,
          entries: [
            ...state.entries,
            {
              presentation: copy.presentation,
              mapId:
                source.mapId === null
                  ? null
                  : (copy.ids.get(source.mapId) ?? null),
            },
          ],
        }
      })
    },
    remove: (id: string, current: LibraryEntry) =>
      transform(current, (state) => {
        find(state, id)
        return {
          entries: state.entries.filter(
            (entry) => entry.presentation.id !== id,
          ),
          activeId: state.activeId === id ? null : state.activeId,
        }
      }),
    import: (p: Presentation, current: LibraryEntry, replaceActive = false) => {
      let candidate = p
      transform(current, (state) => {
        if (
          state.entries.some((entry) => entry.presentation.id === p.id) &&
          !(replaceActive && state.activeId === p.id)
        )
          candidate = clonePresentation(
            p,
            () => crypto.randomUUID(),
            p.title,
          ).presentation
        return {
          entries: [
            ...state.entries.filter(
              (entry) => entry.presentation.id !== candidate.id,
            ),
            { presentation: candidate, mapId: null },
          ],
          activeId:
            replaceActive || state.activeId === null
              ? candidate.id
              : state.activeId,
        }
      })
      return { presentation: candidate, mapId: null }
    },
  }
}
