import type { InstrumentKind } from '../../domain/stage'
import {
  assertMapInstrumentBase,
  instrumentDefinition,
} from '../../domain/presentation/catalog'
import {
  validateIconPng,
  normalizeInstrumentAbbreviation,
} from '../../domain/presentation/customInstruments'
import type {
  BaseId,
  MapInstrument,
  MusicMap,
  Presentation,
  SequenceItem,
  TextTransition,
  PresentationIssue,
  IssueAction,
} from '../../domain/presentation/model'
import {
  issueText,
  validateIssueHistory,
} from '../../domain/presentation/issues'

export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('Era esperado um objeto de dados.')
  return value as Record<string, unknown>
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Era esperada uma lista.')
  return value
}

function string(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Era esperado um texto.')
  return value
}

function id(value: unknown): string {
  const result = string(value)
  if (!result || result !== result.trim())
    throw new Error('ID vazio ou com espaços nas extremidades.')
  return result
}

function name(value: unknown, allowEmpty = false): string {
  const result = string(value)
  if (
    (!allowEmpty && !result) ||
    result.length > 80 ||
    result !== result.trim()
  )
    throw new Error(
      'Nome inválido: use até 80 caracteres sem espaços nas extremidades.',
    )
  return result
}

function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new Error('Era esperado um número finito.')
  return value
}

function references(value: unknown): string[] {
  const ids = array(value).map(id)
  if (new Set(ids).size !== ids.length)
    throw new Error('Referência repetida em uma lista.')
  return ids
}

function instrument(
  value: unknown,
  width: number,
  depth: number,
): MapInstrument {
  const data = record(value)
  const kind = string(data.kind) as InstrumentKind
  instrumentDefinition(kind)
  const customInstrumentId =
    data.customInstrumentId === undefined
      ? undefined
      : id(data.customInstrumentId)
  const baseId = data.baseId === null ? null : (string(data.baseId) as BaseId)
  assertMapInstrumentBase(kind, baseId, customInstrumentId !== undefined)
  const point = record(data.position)
  const x = number(point.x),
    y = number(point.y),
    rotation = number(data.rotation)
  if (
    x < 0 ||
    x > width ||
    y < 0 ||
    y > depth ||
    rotation < 0 ||
    rotation >= 360
  )
    throw new Error(
      'Posição fora do palco ou rotação fora do intervalo [0, 360).',
    )
  return {
    id: id(data.id),
    kind,
    ...(customInstrumentId === undefined ? {} : { customInstrumentId }),
    baseId,
    playerIds: references(data.playerIds),
    position: { x, y },
    rotation,
  }
}

function map(value: unknown): MusicMap {
  const data = record(value),
    stage = record(data.stage)
  const width = number(stage.width),
    depth = number(stage.depth)
  if (width <= 0 || depth <= 0)
    throw new Error('As medidas do palco devem ser positivas.')
  return {
    id: id(data.id),
    title: name(data.title),
    stage: { width, depth },
    ...(data.kumis === undefined
      ? {}
      : {
          kumis: array(data.kumis).map((value) => {
            const item = record(value)
            return {
              id: id(item.id),
              name: name(item.name, true),
              instrumentIds: references(item.instrumentIds),
              playerIds: references(item.playerIds),
            }
          }),
        }),
    instruments: array(data.instruments).map((item) =>
      instrument(item, width, depth),
    ),
  }
}

function legacyActions(value: unknown): string[] {
  const data = record(value)
  if (typeof data.enabled !== 'boolean')
    throw new Error('Modo de etapas inválido.')
  const steps = array(data.steps).map((step) => {
    const actions = array(step).map(string)
    if (actions.length === 0)
      throw new Error('Uma etapa deve conter ao menos uma ação.')
    return actions
  })
  return steps.flat()
}

function transition(value: unknown): TextTransition {
  const data = record(value)
  if (
    data.instructionsFormat !== undefined &&
    data.instructionsFormat !== 'html'
  )
    throw new Error('Formato das instruções desconhecido.')
  if (typeof data.needsReview !== 'boolean')
    throw new Error('O indicador de revisão deve ser verdadeiro ou falso.')
  return {
    id: id(data.id),
    tsunagiName: name(data.tsunagiName, true),
    instructions:
      data.actionPlan === undefined
        ? string(data.instructions)
        : [string(data.instructions), ...legacyActions(data.actionPlan)]
            .filter(Boolean)
            .join('\n'),
    ...(data.instructionsFormat === undefined
      ? {}
      : { instructionsFormat: 'html' as const }),
    participantIds: references(data.participantIds),
    needsReview: data.needsReview,
  }
}

function sequenceItem(value: unknown): SequenceItem {
  const data = record(value)
  if (data.kind !== 'map' && data.kind !== 'transition')
    throw new Error('Tipo de item da sequência desconhecido.')
  return { kind: data.kind, id: id(data.id) }
}

function issue(value: unknown): PresentationIssue {
  const data = record(value)
  const text = issueText(string(data.title), string(data.details))
  if (text.title !== data.title || typeof data.resolved !== 'boolean')
    throw new Error('Pendência inválida.')
  function link(value: unknown) {
    if (value === null) return null
    const item = record(value)
    return { id: id(item.id), label: name(item.label) }
  }
  const result: PresentationIssue = {
    id: id(data.id),
    ...text,
    resolved: data.resolved,
    map: link(data.map),
    person: link(data.person),
    history: array(data.history).map((value) => {
      const entry = record(value)
      if (
        !['created', 'edited', 'resolved', 'reopened'].includes(
          string(entry.action),
        )
      )
        throw new Error('Ação desconhecida no histórico.')
      return { action: entry.action as IssueAction, at: string(entry.at) }
    }),
  }
  validateIssueHistory(result)
  return result
}

/** Construct fresh, whitelisted data; never return objects supplied by the caller. */
export function validateStructure(value: unknown): Presentation {
  const data = record(value)
  if (
    data.includeIssuesInPdf !== undefined &&
    typeof data.includeIssuesInPdf !== 'boolean'
  )
    throw new Error('Opção de pendências no PDF inválida.')
  return {
    ...(data.stageView === undefined
      ? {}
      : {
          stageView: (() => {
            const view = record(data.stageView)
            return validateStageView({
              columns: number(view.columns),
              rows: number(view.rows),
              front: string(view.front) as StageView['front'],
            })
          })(),
        }),
    id: id(data.id),
    title: name(data.title),
    ...(data.issues === undefined
      ? {}
      : { issues: array(data.issues).map(issue) }),
    ...(data.includeIssuesInPdf === undefined
      ? {}
      : { includeIssuesInPdf: data.includeIssuesInPdf }),
    people: array(data.people).map((value) => {
      const person = record(value)
      return { id: id(person.id), name: name(person.name) }
    }),
    rosterIds: references(data.rosterIds),
    ...(data.customInstruments === undefined
      ? {}
      : {
          customInstruments: array(data.customInstruments).map((value) => {
            const item = record(value)
            const kind = string(item.kind) as InstrumentKind
            instrumentDefinition(kind)
            const abbreviation = normalizeInstrumentAbbreviation(
              item.abbreviation === undefined
                ? undefined
                : string(item.abbreviation),
            )
            return {
              id: id(item.id),
              name: name(item.name),
              ...(abbreviation === undefined ? {} : { abbreviation }),
              kind,
              ...(item.png === undefined
                ? {}
                : { png: validateIconPng(string(item.png)) }),
            }
          }),
        }),
    maps: array(data.maps).map(map),
    transitions: array(data.transitions).map(transition),
    sequence: array(data.sequence).map(sequenceItem),
    materials: array(data.materials).map((value) => {
      const item = record(value),
        quantity = number(item.quantity)
      if (!Number.isInteger(quantity) || quantity <= 0)
        throw new Error('Quantidade de material deve ser um inteiro positivo.')
      return { id: id(item.id), name: name(item.name), quantity }
    }),
  }
}
import { validateStageView } from '../../domain/presentation/stageView'
import type { StageView } from '../../domain/presentation/model'
