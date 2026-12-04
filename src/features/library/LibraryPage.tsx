import { useEffect, useRef, useState } from 'react'
import type { useStageEditor } from '../editor/useStageEditor'
import { ConfirmationPopup } from '../../components/ConfirmationPopup'
import {
  importPresentation,
  maxProjectBytes,
} from '../../integrations/presentationFile'
import styles from './library.module.css'
import type { Presentation } from '../../domain/presentation/model'
import { LibraryExport } from './LibraryExport'

type Library = ReturnType<typeof useStageEditor>['library']
export function LibraryPage({
  library,
  onOpened,
  onReview,
  storageMessage = '',
}: {
  library: Library
  onOpened: () => void
  onReview: () => void
  storageMessage?: string
}) {
  const [menu, setMenu] = useState<string | null>(null)
  const [form, setForm] = useState<{ id: string | null; name: string } | null>(
    null,
  )
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [exporting, setExporting] = useState<Presentation | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  function perform(action: () => void, message = '') {
    try {
      action()
      setError('')
      setStatus(message)
      return true
    } catch (error) {
      setError((error as Error).message)
      return false
    }
  }
  function start(id: string | null, name: string) {
    setForm({ id, name })
    setMenu(null)
    setError('')
    setStatus('')
  }
  const removingEntry = library.state.entries.find(
    (entry) => entry.presentation.id === removing,
  )
  return (
    <section className={styles.page} aria-labelledby="library-title">
      <header className={styles.heading}>
        <div>
          <h1 id="library-title">Minhas apresentações</h1>
          <p>Salvas neste navegador</p>
        </div>
        {!form && (
          <div className={styles.toolbar}>
            <button
              type="button"
              disabled={busy}
              onClick={() => start(null, '')}
            >
              + Nova apresentação
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInput.current!.click()}
            >
              {busy ? 'Importando…' : 'Importar arquivo'}
            </button>
          </div>
        )}
      </header>
      <input
        ref={fileInput}
        className={styles.hidden}
        type="file"
        accept=".json,application/json"
        aria-label="Importar apresentação"
        onChange={async (event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          setBusy(true)
          setError('')
          setStatus('')
          try {
            if (file.size > maxProjectBytes)
              throw new Error('O arquivo ultrapassa o limite de 5 MB.')
            const result = importPresentation(await file.text())
            if (!mounted.current) return
            if (result.status !== 'valid') throw new Error(result.message)
            perform(
              () => library.import(result.presentation),
              [
                'Apresentação adicionada à biblioteca.',
                ...result.warnings,
              ].join(' '),
            )
          } catch (error) {
            if (mounted.current) setError((error as Error).message)
          } finally {
            if (mounted.current) setBusy(false)
          }
        }}
      />
      {form ? (
        <form
          className={styles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (
              perform(
                () =>
                  form.id === null
                    ? library.create(form.name)
                    : library.rename(form.id, form.name),
                form.id === null ? 'Apresentação criada.' : 'Nome atualizado.',
              )
            )
              setForm(null)
          }}
        >
          <h2>
            {form.id === null ? 'Nova apresentação' : 'Renomear apresentação'}
          </h2>
          <label>
            Nome da apresentação
            <input
              autoFocus
              value={form.name}
              maxLength={80}
              placeholder="Ex.: Festival de Taiko"
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
          </label>
          <div className={styles.toolbar}>
            <button
              type="button"
              onClick={() => {
                setForm(null)
                setError('')
              }}
            >
              Cancelar
            </button>
            <button type="submit">
              {form.id === null ? 'Criar apresentação' : 'Salvar'}
            </button>
          </div>
        </form>
      ) : (
        <div>
          {!library.state.entries.length && (
            <p className={styles.empty}>
              Nenhuma apresentação salva. Crie uma apresentação ou importe um
              arquivo.
            </p>
          )}
          {library.state.entries.map(({ presentation: p }) => (
            <div key={p.id} className={styles.row}>
              <div>
                <p className={styles.name}>
                  {p.title}
                  {library.state.activeId === p.id && <span>Aberta</span>}
                </p>
                <p className={styles.meta}>
                  {p.maps.length} música(s) · {p.people.length} integrante(s)
                </p>
              </div>
              <div className={styles.rowActions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    perform(() => {
                      library.open(p.id)
                      onOpened()
                    })
                  }
                >
                  Abrir para editar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMenu(null)
                    setStatus('')
                    setExporting(p)
                  }}
                >
                  Exportar
                </button>
                <div
                  className={styles.menuWrap}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setMenu(null)
                  }}
                >
                  <button
                    type="button"
                    className={styles.more}
                    disabled={busy}
                    aria-label={`Opções de ${p.title}`}
                    aria-expanded={menu === p.id}
                    aria-haspopup="menu"
                    onClick={() => setMenu(menu === p.id ? null : p.id)}
                  >
                    ⋯
                  </button>
                  {menu === p.id && (
                    <div
                      className={styles.menu}
                      role="menu"
                      aria-label={`Opções de ${p.title}`}
                    >
                      <button
                        role="menuitem"
                        onClick={() => start(p.id, p.title)}
                      >
                        Renomear
                      </button>
                      <button
                        role="menuitem"
                        onClick={() => {
                          perform(
                            () => library.duplicate(p.id),
                            'Cópia criada. A apresentação original foi mantida.',
                          )
                          setMenu(null)
                        }}
                      >
                        Duplicar
                      </button>
                      <button
                        role="menuitem"
                        className={styles.danger}
                        onClick={() => {
                          setRemoving(p.id)
                          setMenu(null)
                          setError('')
                        }}
                      >
                        Excluir
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {!removingEntry && (error || storageMessage) && (
        <p role="alert">{error || storageMessage}</p>
      )}
      <p role="status">{status}</p>
      {exporting && (
        <LibraryExport
          presentation={exporting}
          onClose={(message = '') => {
            setExporting(null)
            setStatus(message)
          }}
          onReview={() => {
            library.open(exporting.id)
            onReview()
            setExporting(null)
          }}
        />
      )}
      {removingEntry && (
        <ConfirmationPopup
          title="Excluir apresentação"
          dismissActionIndex={0}
          actions={[
            {
              label: 'Cancelar',
              onClick: () => {
                setRemoving(null)
                setError('')
              },
            },
            {
              label: 'Excluir apresentação',
              onClick: () => {
                if (
                  perform(
                    () => library.remove(removingEntry.presentation.id),
                    'Apresentação excluída.',
                  )
                )
                  setRemoving(null)
              },
            },
          ]}
        >
          <p>Excluir “{removingEntry.presentation.title}” deste navegador?</p>
          {error && <p role="alert">{error}</p>}
        </ConfirmationPopup>
      )}
    </section>
  )
}
