import { expect, it } from 'vitest'
import {
  defaultStageView,
  setStageView,
  stagePoint,
  validateStageView,
} from './stageView'
import { presentationFixture } from '../../test/presentationFixture'

it('configura todos os mapas sem alterar a formação física e transforma a vista de forma reversível', () => {
  const p = presentationFixture(),
    view = { columns: 4, rows: 3, front: 'bottom' as const }
  const next = setStageView(p, view)
  expect(next.stageView).toEqual(view)
  expect(next.maps).toBe(p.maps)
  expect(p.stageView).toBeUndefined()
  const stage = { width: 12, depth: 8 },
    point = { x: 3.25, y: 1.5 }
  expect(stagePoint(point, stage, 'top')).toEqual(point)
  expect(stagePoint(point, stage, 'bottom')).toEqual({ x: 8.75, y: 6.5 })
  expect(
    stagePoint(stagePoint(point, stage, 'bottom'), stage, 'bottom'),
  ).toEqual(point)
  expect(validateStageView({ columns: 1, rows: 20, front: 'top' })).toEqual({
    columns: 1,
    rows: 20,
    front: 'top',
  })
  expect(defaultStageView).toEqual({ columns: 10, rows: 6, front: 'top' })
})
it.each([
  { columns: 0 },
  { columns: 21 },
  { columns: 1.5 },
  { columns: NaN },
  { rows: 0 },
  { rows: 21 },
  { rows: 1.5 },
  { front: 'side' },
])('recusa configurações inválidas sem alterar o projeto: %j', (invalid) => {
  expect(() =>
    validateStageView({
      ...defaultStageView,
      ...invalid,
    } as typeof defaultStageView),
  ).toThrow('1 a 20')
})
