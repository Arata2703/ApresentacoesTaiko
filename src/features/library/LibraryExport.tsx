import { useState } from 'react'
import type { Presentation } from '../../domain/presentation/model'
import { ConfirmationPopup } from '../../components/ConfirmationPopup'
import {
  exportEditablePresentation,
  exportPresentation,
} from '../../integrations/exportPresentation'
import styles from './library.module.css'

export function LibraryExport({
  presentation,
  onClose,
  onReview,
}: {
  presentation: Presentation
  onClose: (message?: string) => void
  onReview: () => void
}) {
  const [includeIssues, setIncludeIssues] = useState(
    presentation.includeIssuesInPdf ?? false,
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const openIssues = (presentation.issues ?? []).filter(
    (issue) => !issue.resolved,
  ).length
  async function run(editable: boolean) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const saved = await (editable
        ? exportEditablePresentation(presentation)
        : exportPresentation({
            ...presentation,
            includeIssuesInPdf: includeIssues,
          }))
      if (saved === false)
        setMessage('Exportação cancelada. Seus dados foram preservados.')
      else onClose(editable ? 'Arquivo editável salvo.' : 'PDF exportado.')
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Não foi possível exportar. Tente novamente. Seus dados foram preservados.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <ConfirmationPopup
      title="Exportar apresentação"
      dismissActionIndex={0}
      actions={
        busy
          ? []
          : [
              { label: 'Cancelar', onClick: () => onClose() },
              {
                label: 'Baixar editável (.json)',
                onClick: () => void run(true),
              },
              ...(openIssues
                ? [
                    {
                      label: 'Revisar pendências',
                      onClick: () => {
                        try {
                          onReview()
                        } catch (error) {
                          setError((error as Error).message)
                        }
                      },
                    },
                  ]
                : []),
              {
                label: openIssues ? 'Exportar mesmo assim' : 'Exportar PDF',
                onClick: () => void run(false),
              },
            ]
      }
    >
      <p>{presentation.title}</p>
      {busy ? (
        <p role="status">Escolha o destino e aguarde a geração do arquivo…</p>
      ) : (
        <>
          {openIssues ? (
            <>
              <p>
                Há {openIssues} pendência(s) aberta(s). Você pode revisar ou
                exportar mesmo assim.
              </p>
              <label className={styles.pdfOption}>
                <input
                  type="checkbox"
                  checked={includeIssues}
                  onChange={(event) => setIncludeIssues(event.target.checked)}
                />
                Inserir pendências no PDF
              </label>
            </>
          ) : (
            <p>
              O arquivo editável permite guardar uma cópia e continuar em outro
              dispositivo.
            </p>
          )}
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </ConfirmationPopup>
  )
}
