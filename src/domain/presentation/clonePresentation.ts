import type { Presentation } from './model'
import { named, presentationIds } from './rules'

/** Copies every owned identity and reference; catalog base identifiers stay shared. */
export function clonePresentation(
  source: Presentation,
  newId: () => string,
  title: string,
) {
  const copy = structuredClone(source)
  const originalIds = new Set([
    ...presentationIds(source),
    ...(source.issues ?? []).flatMap((issue) =>
      [issue.map?.id, issue.person?.id].filter(
        (id): id is string => id !== undefined,
      ),
    ),
  ])
  const ids = new Map<string, string>()
  function remap(old: string): string {
    const existing = ids.get(old)
    if (existing) return existing
    const next = newId()
    if (
      !next.trim() ||
      next !== next.trim() ||
      originalIds.has(next) ||
      [...ids.values()].includes(next)
    )
      throw new Error('A cópia precisa de identificadores novos e únicos.')
    ids.set(old, next)
    return next
  }
  const presentation: Presentation = {
    ...copy,
    id: remap(copy.id),
    title: named(title),
    people: copy.people.map((item) => ({ ...item, id: remap(item.id) })),
    rosterIds: copy.rosterIds.map(remap),
    maps: copy.maps.map((map) => ({
      ...map,
      id: remap(map.id),
      instruments: map.instruments.map((item) => ({
        ...item,
        id: remap(item.id),
        playerIds: item.playerIds.map(remap),
        ...(item.customInstrumentId === undefined
          ? {}
          : { customInstrumentId: remap(item.customInstrumentId) }),
      })),
      ...(map.kumis === undefined
        ? {}
        : {
            kumis: map.kumis.map((k) => ({
              ...k,
              id: remap(k.id),
              instrumentIds: k.instrumentIds.map(remap),
              playerIds: k.playerIds.map(remap),
            })),
          }),
    })),
    transitions: copy.transitions.map((item) => ({
      ...item,
      id: remap(item.id),
      participantIds: item.participantIds.map(remap),
    })),
    sequence: copy.sequence.map((item) => ({ ...item, id: remap(item.id) })),
    materials: copy.materials.map((item) => ({ ...item, id: remap(item.id) })),
    ...(copy.customInstruments === undefined
      ? {}
      : {
          customInstruments: copy.customInstruments.map((item) => ({
            ...item,
            id: remap(item.id),
          })),
        }),
    ...(copy.issues === undefined
      ? {}
      : {
          issues: copy.issues.map((issue) => ({
            ...issue,
            id: remap(issue.id),
            map:
              issue.map === null
                ? null
                : { ...issue.map, id: remap(issue.map.id) },
            person:
              issue.person === null
                ? null
                : { ...issue.person, id: remap(issue.person.id) },
          })),
        }),
  }
  return { presentation, ids }
}
