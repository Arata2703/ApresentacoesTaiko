import type {
  Position,
  Presentation,
  StageDimensions,
  StageView,
} from './model'

export const defaultStageView: StageView = {
  columns: 10,
  rows: 6,
  front: 'top',
}
export function validateStageView(view: StageView): StageView {
  if (
    !Number.isInteger(view.columns) ||
    view.columns < 1 ||
    view.columns > 20 ||
    !Number.isInteger(view.rows) ||
    view.rows < 1 ||
    view.rows > 20 ||
    (view.front !== 'top' && view.front !== 'bottom')
  )
    throw new Error(
      'Use linhas e colunas inteiras de 1 a 20 e uma orientação válida.',
    )
  return { columns: view.columns, rows: view.rows, front: view.front }
}
export function setStageView(p: Presentation, view: StageView): Presentation {
  return { ...p, stageView: validateStageView(view) }
}
/** Involutive: the same transform maps physical coordinates to view and back. */
export function stagePoint(
  point: Position,
  stage: StageDimensions,
  front: StageView['front'],
): Position {
  return front === 'top'
    ? { ...point }
    : { x: stage.width - point.x, y: stage.depth - point.y }
}
