import { ConfirmationPopup } from '../../../components/ConfirmationPopup'
import { useState } from 'react'
import type {
  StageDimensions,
  StageView,
} from '../../../domain/presentation/model'
import { dimensions } from '../../../domain/presentation/rules'
import { validateStageView } from '../../../domain/presentation/stageView'
import { StageResizeConflict } from '../../../domain/presentation/maps'
import styles from './stageSettings.module.css'

export function StageSettings({
  stage,
  view,
  onApply,
  onViewChange,
}: {
  stage: StageDimensions
  view: StageView
  onApply: (stage: StageDimensions, allowReposition?: boolean) => void
  onViewChange: (view: StageView) => void
}) {
  const [draft, setDraft] = useState({
    width: String(stage.width),
    depth: String(stage.depth),
    columns: String(view.columns),
    rows: String(view.rows),
  })
  const [error, setError] = useState('')
  const [pending, setPending] = useState<{
    stage: StageDimensions
    affected: StageResizeConflict['affected']
  } | null>(null)
  function applyDimensions(key: 'width' | 'depth') {
    const next = { ...stage, [key]: Number(draft[key]) }
    setError('')
    try {
      dimensions(next)
      if (next.width === stage.width && next.depth === stage.depth) return
      onApply(next)
    } catch (failure) {
      if (failure instanceof StageResizeConflict)
        setPending({ stage: next, affected: failure.affected })
      else setError((failure as Error).message)
    }
  }
  function changeGrid(key: 'columns' | 'rows', value: string) {
    setDraft((d) => ({ ...d, [key]: value }))
    try {
      const next = validateStageView({ ...view, [key]: Number(value) })
      onViewChange(next)
      setError('')
    } catch (failure) {
      setError((failure as Error).message)
    }
  }
  function dismiss() {
    setPending(null)
    setDraft((d) => ({
      ...d,
      width: String(stage.width),
      depth: String(stage.depth),
    }))
  }
  return (
    <details className={styles.settings}>
      <summary>
        Configuração do palco · {stage.width} × {stage.depth} m
      </summary>
      <div className={styles.panel}>
        <p>As configurações valem para todos os mapas desta apresentação.</p>
        <div className={styles.groups}>
          <fieldset>
            <legend>Dimensões</legend>
            <div className={styles.fields}>
              {(['width', 'depth'] as const).map((key) => (
                <label key={key}>
                  {key === 'width'
                    ? 'Largura do palco · m'
                    : 'Profundidade do palco · m'}
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={draft[key]}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [key]: e.target.value }))
                    }
                    onBlur={() => applyDimensions(key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        e.currentTarget.blur()
                      }
                    }}
                  />
                </label>
              ))}
            </div>
            <p>
              Atualiza ao sair do campo ou pressionar Enter. A formação
              acompanha o centro do palco.
            </p>
          </fieldset>
          <fieldset>
            <legend>Grade</legend>
            <div className={styles.fields}>
              {(['columns', 'rows'] as const).map((key) => (
                <label key={key}>
                  {key === 'columns' ? 'Colunas' : 'Linhas'}
                  <input
                    type="number"
                    min="1"
                    max="20"
                    step="1"
                    value={draft[key]}
                    onChange={(e) => changeGrid(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <p>
              Cada célula ·{' '}
              {(stage.width / view.columns).toLocaleString('pt-BR', {
                maximumFractionDigits: 2,
              })}{' '}
              ×{' '}
              {(stage.depth / view.rows).toLocaleString('pt-BR', {
                maximumFractionDigits: 2,
              })}{' '}
              m
            </p>
          </fieldset>
          <fieldset>
            <legend>Orientação</legend>
            <div className={styles.fields}>
              <label>
                Frente do palco
                <select
                  value={view.front}
                  onChange={(e) =>
                    onViewChange({
                      ...view,
                      front: e.target.value as StageView['front'],
                    })
                  }
                >
                  <option value="top">Em cima</option>
                  <option value="bottom">Embaixo</option>
                </select>
              </label>
            </div>
            <p>Muda a vista, preservando a formação física.</p>
          </fieldset>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      {pending && (
        <ConfirmationPopup
          title="Prosseguir com o redimensionamento?"
          dismissActionIndex={0}
          actions={[
            { label: 'Cancelar', onClick: dismiss },
            {
              label: 'Confirmar',
              onClick: () => {
                try {
                  onApply(pending.stage, true)
                  setPending(null)
                  setError('')
                } catch (failure) {
                  setError((failure as Error).message)
                  dismiss()
                }
              },
            },
          ]}
        >
          <p>
            Algumas músicas precisarão ter instrumentos reposicionados. Ao
            prosseguir, os instrumentos afetados irão para a borda mais próxima.
          </p>
          <ul>
            {pending.affected.map((map) => (
              <li key={map.id}>{map.title}</li>
            ))}
          </ul>
        </ConfirmationPopup>
      )}
    </details>
  )
}
