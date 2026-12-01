import type { IssueLink, Presentation, PresentationIssue } from './model'
import { assertNewId, byId } from './rules'

export interface IssueInput {
  title: string
  details: string
  mapId: string | null
  personId: string | null
}

export function issueText(title: string, details: string) {
  const normalized = title.trim()
  if (!normalized || normalized.length > 120)
    throw new Error('Informe uma pendência de 1 a 120 caracteres.')
  if (details.length > 5000)
    throw new Error('Use até 5000 caracteres nos detalhes.')
  return { title: normalized, details }
}

export function issueTime(at: string) {
  if (!Number.isFinite(Date.parse(at)) || new Date(at).toISOString() !== at)
    throw new Error('Data do histórico inválida.')
  return at
}

export function validateIssueHistory(issue: PresentationIssue) {
  let resolved = false
  let previous = ''
  if (issue.history[0]?.action !== 'created')
    throw new Error('O histórico deve começar com a criação da pendência.')
  issue.history.forEach((entry, index) => {
    issueTime(entry.at)
    if (entry.at < previous) throw new Error('Histórico fora de ordem.')
    if (entry.action === 'created' && index !== 0)
      throw new Error('Criação repetida no histórico.')
    if (entry.action === 'resolved' || entry.action === 'reopened') {
      if (resolved === (entry.action === 'resolved'))
        throw new Error('Mudança de situação inválida no histórico.')
      resolved = !resolved
    }
    previous = entry.at
  })
  if (resolved !== issue.resolved)
    throw new Error('A situação da pendência não corresponde ao histórico.')
}

function link(
  entries: readonly { id: string; name: string }[],
  id: string | null,
  previous?: IssueLink | null,
): IssueLink | null {
  if (id === null) return null
  const current = entries.find((item) => item.id === id)
  if (current) return { id, label: current.name }
  if (previous?.id === id) return previous
  throw new Error('O vínculo escolhido não existe mais.')
}

function values(
  p: Presentation,
  input: IssueInput,
  previous?: PresentationIssue,
) {
  return {
    ...issueText(input.title, input.details),
    map: link(
      p.maps.map((m) => ({ id: m.id, name: m.title })),
      input.mapId,
      previous?.map,
    ),
    person: link(p.people, input.personId, previous?.person),
  }
}

export function createIssue(
  p: Presentation,
  id: string,
  input: IssueInput,
  at: string,
): Presentation {
  assertNewId(p, id)
  const issue: PresentationIssue = {
    ...values(p, input),
    id,
    resolved: false,
    history: [{ action: 'created', at: issueTime(at) }],
  }
  return { ...p, issues: [...(p.issues ?? []), issue] }
}

function replace(p: Presentation, issue: PresentationIssue): Presentation {
  validateIssueHistory(issue)
  return {
    ...p,
    issues: p.issues!.map((item) => (item.id === issue.id ? issue : item)),
  }
}

export function editIssue(
  p: Presentation,
  id: string,
  input: IssueInput,
  at: string,
): Presentation {
  const issue = byId(p.issues ?? [], id)
  const next = values(p, input, issue)
  if (
    JSON.stringify(next) ===
    JSON.stringify({
      title: issue.title,
      details: issue.details,
      map: issue.map,
      person: issue.person,
    })
  )
    return p
  return replace(p, {
    ...issue,
    ...next,
    history: [...issue.history, { action: 'edited', at: issueTime(at) }],
  })
}

export function setIssueResolved(
  p: Presentation,
  id: string,
  resolved: boolean,
  at: string,
): Presentation {
  const issue = byId(p.issues ?? [], id)
  if (issue.resolved === resolved) return p
  return replace(p, {
    ...issue,
    resolved,
    history: [
      ...issue.history,
      { action: resolved ? 'resolved' : 'reopened', at: issueTime(at) },
    ],
  })
}

export function issueContext(p: Presentation, issue: PresentationIssue) {
  return {
    music: issue.map
      ? (p.maps.find((m) => m.id === issue.map!.id)?.title ??
        `${issue.map.label} (música removida)`)
      : 'Toda a apresentação',
    person: issue.person
      ? (p.people.find((person) => person.id === issue.person!.id)?.name ??
        `${issue.person.label} (integrante removido)`)
      : '',
  }
}
