import { useState } from 'react'
import type { Presentation } from '../../domain/presentation/model'
import {
  createIssue,
  editIssue,
  issueContext,
  setIssueResolved,
  type IssueInput,
} from '../../domain/presentation/issues'
import { serializePresentation } from '../../integrations/presentationFile'
import { IssueForm } from './IssueForm'
import styles from './issues.module.css'

export function IssuesPage({
  presentation,
  onUpdate,
}: {
  presentation: Presentation
  onUpdate: (change: (p: Presentation) => Presentation) => void
}) {
  const [resolved, setResolved] = useState(false)
  const [editing, setEditing] = useState<string | null | undefined>(undefined)
  const [status, setStatus] = useState('')
  const issues = presentation.issues ?? []
  const selected = issues.find((item) => item.id === editing)
  function commit(next: Presentation) {
    // Fail visibly before applying a change that cannot be exported or cached.
    serializePresentation(next)
    onUpdate(() => next)
  }
  function save(input: IssueInput, nextResolved?: boolean) {
    const at = new Date().toISOString()
    let next = selected
      ? editIssue(presentation, selected.id, input, at)
      : createIssue(presentation, crypto.randomUUID(), input, at)
    if (selected && nextResolved !== undefined)
      next = setIssueResolved(next, selected.id, nextResolved, at)
    commit(next)
    if (nextResolved !== undefined) setResolved(nextResolved)
    setEditing(undefined)
    setStatus('Pendência salva.')
  }
  const visible = issues.filter((item) => item.resolved === resolved)
  return (
    <section className={styles.page} aria-labelledby="issues-title">
      <header className={styles.heading}>
        <h1 id="issues-title">Pendências</h1>
        {editing === undefined && (
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setStatus('')
            }}
          >
            + Nova pendência
          </button>
        )}
      </header>
      {editing !== undefined ? (
        <IssueForm
          key={editing ?? 'new'}
          presentation={presentation}
          issue={selected}
          onSave={save}
          onCancel={() => {
            setEditing(undefined)
            setStatus('')
          }}
        />
      ) : (
        <>
          <div className={styles.filters} aria-label="Situação das pendências">
            <button
              type="button"
              aria-pressed={!resolved}
              onClick={() => setResolved(false)}
            >
              Abertas
            </button>
            <button
              type="button"
              aria-pressed={resolved}
              onClick={() => setResolved(true)}
            >
              Resolvidas
            </button>
          </div>
          <div className={styles.list}>
            {!visible.length && (
              <p className={styles.empty}>
                {resolved
                  ? 'Nenhuma pendência resolvida.'
                  : 'Nenhuma pendência aberta.'}
              </p>
            )}
            {visible.map((issue) => {
              const context = issueContext(presentation, issue)
              return (
                <div className={styles.row} key={issue.id}>
                  <button
                    type="button"
                    className={styles.item}
                    onClick={() => {
                      setEditing(issue.id)
                      setStatus('')
                    }}
                  >
                    {issue.title}
                  </button>
                  <p className={styles.meta}>
                    {[context.music, context.person]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )
            })}
          </div>
          <label className={styles.pdf}>
            <input
              type="checkbox"
              checked={presentation.includeIssuesInPdf ?? false}
              onChange={(event) => {
                const includeIssuesInPdf = event.target.checked
                try {
                  commit({ ...presentation, includeIssuesInPdf })
                  setStatus('')
                } catch (error) {
                  setStatus((error as Error).message)
                }
              }}
            />
            Incluir pendências no PDF
          </label>
        </>
      )}
      <p role="status">{status}</p>
    </section>
  )
}
