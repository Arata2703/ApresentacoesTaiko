import { expect, it } from 'vitest'
import { createIssue, setIssueResolved } from '../../domain/presentation/issues'
import { removeMap } from '../../domain/presentation/maps'
import { removePresentationPerson } from '../../domain/presentation/people'
import { presentationFixture } from '../../test/presentationFixture'
import { importPresentation, serializePresentation } from './index'
import {
  readPresentationCache,
  savePresentationCache,
} from '../presentationCache'

const at = '2026-11-27T12:00:00.000Z'
function fixture() {
  let p = createIssue(
    presentationFixture(),
    'issue',
    {
      title: 'Rever montagem',
      details: 'Texto <original>',
      mapId: 'a',
      personId: 'ana',
    },
    at,
  )
  p = setIssueResolved(p, 'issue', true, at)
  return {
    ...removeMap(removePresentationPerson(p, 'ana'), 'a'),
    includeIssuesInPdf: true,
  }
}

it('reabre arquivo v4 e cópia local com texto, situação, histórico e vínculos removidos', () => {
  const p = fixture()
  const source = serializePresentation(p)
  expect(JSON.parse(source).version).toBe(4)
  expect(importPresentation(source)).toMatchObject({
    status: 'valid',
    presentation: p,
  })
  expect(savePresentationCache(p, 'b')).toBe('')
  expect(readPresentationCache().data).toEqual({ presentation: p, mapId: 'b' })
  expect(
    importPresentation(
      serializePresentation({ ...p, issues: [], includeIssuesInPdf: false }),
    ),
  ).toMatchObject({
    status: 'valid',
    presentation: { issues: [], includeIssuesInPdf: false },
  })
  expect(JSON.parse(serializePresentation({ ...p, issues: [] })).version).toBe(
    4,
  )
})

it.each([
  'title',
  'spaces',
  'details',
  'resolved',
  'action',
  'date',
  'history',
  'link',
  'duplicate',
  'pdf',
] as const)('recusa dados inválidos da pendência: %s', (kind) => {
  const data = JSON.parse(serializePresentation(fixture()))
  const issue = data.presentation.issues[0]
  if (kind === 'title') issue.title = ''
  if (kind === 'spaces') issue.title = ' Pendente '
  if (kind === 'details') issue.details = 9
  if (kind === 'resolved') issue.resolved = 'yes'
  if (kind === 'action') issue.history[0].action = 'unknown'
  if (kind === 'date') issue.history[0].at = 'invalid'
  if (kind === 'history') issue.history = []
  if (kind === 'link') issue.map = { id: '', label: 'Música' }
  if (kind === 'duplicate') issue.id = data.presentation.id
  if (kind === 'pdf') data.presentation.includeIssuesInPdf = 'yes'
  expect(importPresentation(JSON.stringify(data)).status).toBe('error')
})
