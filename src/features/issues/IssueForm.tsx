import { useState } from 'react'
import type {
  IssueAction,
  IssueLink,
  Presentation,
  PresentationIssue,
} from '../../domain/presentation/model'
import { type IssueInput } from '../../domain/presentation/issues'
import styles from './issues.module.css'

const actions: Record<IssueAction, string> = {
  created: 'Criada',
  edited: 'Dados atualizados',
  resolved: 'Resolvida',
  reopened: 'Reaberta',
}

function LinkSelect({
  label,
  value,
  previous,
  entries,
  empty,
  onChange,
}: {
  label: string
  value: string
  previous: IssueLink | null | undefined
  entries: readonly { id: string; name: string }[]
  empty: string
  onChange: (value: string) => void
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{empty}</option>
        {previous && !entries.some((item) => item.id === previous.id) && (
          <option value={previous.id}>{previous.label} (removido)</option>
        )}
        {entries.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function IssueForm({
  presentation,
  issue,
  onSave,
  onCancel,
}: {
  presentation: Presentation
  issue?: PresentationIssue
  onSave: (input: IssueInput, resolved?: boolean) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(issue?.title ?? '')
  const [details, setDetails] = useState(issue?.details ?? '')
  const [mapId, setMapId] = useState(issue?.map?.id ?? '')
  const [personId, setPersonId] = useState(issue?.person?.id ?? '')
  const [error, setError] = useState('')
  function save(resolved?: boolean) {
    try {
      onSave(
        { title, details, mapId: mapId || null, personId: personId || null },
        resolved,
      )
    } catch (error) {
      setError((error as Error).message)
    }
  }
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <label>
        Pendência
        <input
          autoFocus
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label>
        Detalhes
        <textarea
          value={details}
          maxLength={5000}
          onChange={(event) => setDetails(event.target.value)}
        />
      </label>
      <div className={styles.links}>
        <LinkSelect
          label="Música · opcional"
          empty="Toda a apresentação"
          entries={presentation.maps.map((m) => ({ id: m.id, name: m.title }))}
          previous={issue?.map}
          value={mapId}
          onChange={setMapId}
        />
        <LinkSelect
          label="Integrante · opcional"
          empty="Sem vínculo"
          entries={presentation.people}
          previous={issue?.person}
          value={personId}
          onChange={setPersonId}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        <div>
          {issue && (
            <button type="button" onClick={() => save(!issue.resolved)}>
              {issue.resolved ? 'Reabrir' : 'Resolver'}
            </button>
          )}
        </div>
        <div>
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit">Salvar</button>
        </div>
      </div>
      {issue && (
        <section className={styles.history} aria-label="Histórico da pendência">
          <h2>Histórico</h2>
          <ol>
            {issue.history.map((entry, index) => (
              <li key={index}>
                {actions[entry.action]} ·{' '}
                <time dateTime={entry.at}>
                  {new Date(entry.at).toLocaleString('pt-BR')}
                </time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </form>
  )
}
