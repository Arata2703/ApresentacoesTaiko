import { expect, it } from 'vitest'
import { serializePresentation, importPresentation } from './index'
import { presentationFixture } from '../../test/presentationFixture'
import { clonePresentation } from '../../domain/presentation/clonePresentation'

it('salva a configuração na versão 5, reabre e preserva na duplicação sem mudar arquivos antigos', () => {
  const p = {
    ...presentationFixture(),
    stageView: { columns: 4, rows: 3, front: 'bottom' as const },
  }
  const source = serializePresentation(p)
  expect(JSON.parse(source).version).toBe(5)
  expect(importPresentation(source)).toMatchObject({
    status: 'valid',
    presentation: p,
  })
  let id = 0
  expect(
    clonePresentation(p, () => `copy-${++id}`, 'Cópia').presentation.stageView,
  ).toEqual(p.stageView)
  expect(JSON.parse(serializePresentation(presentationFixture())).version).toBe(
    1,
  )
})
it.each([
  null,
  { columns: '4', rows: 3, front: 'top' },
  { columns: 4, rows: 0, front: 'top' },
  { columns: 4, rows: 3, front: 'side' },
])('recusa configuração malformada no arquivo: %j', (stageView) => {
  const file = JSON.parse(serializePresentation(presentationFixture()))
  file.version = 5
  file.presentation.stageView = stageView
  expect(importPresentation(JSON.stringify(file))).toMatchObject({
    status: 'error',
    code: 'invalid-data',
  })
})
