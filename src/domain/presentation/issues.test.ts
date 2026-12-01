import { describe, expect, it } from 'vitest'
import { presentationFixture } from '../../test/presentationFixture'
import { freeze } from '../../test/freeze'
import { removeMap, renameMap } from './maps'
import { removePresentationPerson, renamePerson } from './people'
import {
  createIssue,
  editIssue,
  issueContext,
  issueText,
  issueTime,
  setIssueResolved,
  validateIssueHistory,
  type IssueInput,
} from './issues'
import { assertNewId } from './rules'

const at = '2026-11-27T12:00:00.000Z'
const later = '2026-11-27T12:01:00.000Z'
const input: IssueInput = {
  title: ' Confirmar posição ',
  details: 'Verificar passagem.\nAntes do ensaio.',
  mapId: 'a',
  personId: 'ana',
}
const fixture = () => createIssue(presentationFixture(), 'issue', input, at)

describe('pendências manuais', () => {
  it('cria identidade, normaliza título e registra contexto e criação sem alterar a origem', () => {
    const original = freeze(presentationFixture())
    const p = createIssue(original, 'issue', input, at)
    expect(p.issues![0]).toEqual({
      id: 'issue',
      title: 'Confirmar posição',
      details: input.details,
      map: { id: 'a', label: 'Ibuki' },
      person: { id: 'ana', label: 'Ana' },
      resolved: false,
      history: [{ action: 'created', at }],
    })
    expect(original.issues).toBeUndefined()
    expect(() => assertNewId(p, 'issue')).toThrow('já utilizado')
    expect(() => createIssue(p, 'issue', input, at)).toThrow('já utilizado')
    expect(
      createIssue(p, 'other', { ...input, mapId: null, personId: null }, at)
        .issues,
    ).toHaveLength(2)
  })
  it('edita sem perder resolução, evita eventos sem mudança e mantém outras questões', () => {
    let p = createIssue(fixture(), 'other', input, at)
    p = setIssueResolved(p, 'issue', true, at)
    expect(
      editIssue(p, 'issue', { ...input, title: input.title.trim() }, later),
    ).toBe(p)
    const next = editIssue(
      p,
      'issue',
      {
        ...input,
        title: 'Rever posição',
        details: '',
        mapId: null,
        personId: null,
      },
      later,
    )
    expect(next.issues![0]).toMatchObject({
      title: 'Rever posição',
      details: '',
      map: null,
      person: null,
      resolved: true,
    })
    expect(next.issues![0]!.history.map((e) => e.action)).toEqual([
      'created',
      'resolved',
      'edited',
    ])
    expect(next.issues![1]).toBe(p.issues![1])
  })
  it('resolve e reabre preservando texto e histórico, sem duplicar situação já aplicada', () => {
    const original = freeze(fixture())
    expect(setIssueResolved(original, 'issue', false, later)).toBe(original)
    const resolved = setIssueResolved(original, 'issue', true, at)
    expect(setIssueResolved(resolved, 'issue', true, later)).toBe(resolved)
    const reopened = setIssueResolved(resolved, 'issue', false, later)
    expect(reopened.issues![0]!.history.map((e) => e.action)).toEqual([
      'created',
      'resolved',
      'reopened',
    ])
    expect(reopened.issues![0]!.title).toBe(original.issues![0]!.title)
    expect(original.issues![0]!.resolved).toBe(false)
  })
  it('acompanha renomes e preserva texto, vínculos removidos e edição após remoção', () => {
    let p = renameMap(
      renamePerson(fixture(), 'ana', 'Ana Silva'),
      'a',
      'Ibuki novo',
    )
    expect(issueContext(p, p.issues![0]!)).toEqual({
      music: 'Ibuki novo',
      person: 'Ana Silva',
    })
    p = editIssue(p, 'issue', input, at)
    p = removeMap(removePresentationPerson(p, 'ana'), 'a')
    expect(issueContext(p, p.issues![0]!)).toEqual({
      music: 'Ibuki novo (música removida)',
      person: 'Ana Silva (integrante removido)',
    })
    p = editIssue(
      p,
      'issue',
      { ...input, details: 'Continuar acompanhando' },
      later,
    )
    expect(p.issues![0]!.details).toBe('Continuar acompanhando')
    const detached = editIssue(
      p,
      'issue',
      { ...input, mapId: null, personId: null },
      later,
    )
    expect(issueContext(detached, detached.issues![0]!)).toEqual({
      music: 'Toda a apresentação',
      person: '',
    })
  })
  it.each(['mapId', 'personId'] as const)(
    'recusa vínculo inexistente em %s sem alterar o projeto',
    (field) => {
      const p = freeze(fixture())
      expect(() =>
        createIssue(p, 'other', { ...input, [field]: 'absent' }, at),
      ).toThrow('vínculo')
      expect(() =>
        editIssue(p, 'issue', { ...input, [field]: 'absent' }, later),
      ).toThrow('vínculo')
    },
  )
  it('recusa edição e resolução de questão inexistente em apresentação antiga', () => {
    expect(() => editIssue(presentationFixture(), 'absent', input, at)).toThrow(
      'Referência',
    )
    expect(() =>
      setIssueResolved(presentationFixture(), 'absent', true, at),
    ).toThrow('Referência')
  })
  it.each(['', '  ', 'x'.repeat(121)])(
    'recusa título inválido: %j',
    (title) => {
      expect(() => issueText(title, '')).toThrow('120')
    },
  )
  it('aceita os limites de texto e recusa detalhes maiores que o permitido', () => {
    expect(issueText('x'.repeat(120), 'a'.repeat(5000)).details).toHaveLength(
      5000,
    )
    expect(() => issueText('Título', 'a'.repeat(5001))).toThrow('5000')
  })
  it.each(['invalid', '2026-11-27'])(
    'recusa data inválida ou não canônica: %s',
    (date) => {
      expect(() => issueTime(date)).toThrow('Data')
    },
  )
  it.each([
    'empty',
    'first',
    'duplicate',
    'order',
    'resolve',
    'reopen',
    'state',
  ] as const)('recusa histórico inconsistente: %s', (kind) => {
    const issue = fixture().issues![0]!
    const created = issue.history[0]!
    const histories = {
      empty: [],
      first: [{ action: 'edited', at }],
      duplicate: [created, created],
      order: [created, { action: 'edited', at: '2026-11-26T12:00:00.000Z' }],
      resolve: [
        created,
        { action: 'resolved', at },
        { action: 'resolved', at },
      ],
      reopen: [created, { action: 'reopened', at }],
      state: [created],
    } as const
    expect(() =>
      validateIssueHistory({
        ...issue,
        resolved: kind === 'state',
        history: histories[kind],
      }),
    ).toThrow()
  })
})
