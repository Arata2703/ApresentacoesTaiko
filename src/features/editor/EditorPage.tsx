import { StageWorkspace } from './components/StageWorkspace'
import { PresentationHeader } from './components/PresentationHeader'
import { PresentationSidebar } from './components/PresentationSidebar'
import { MapHeading } from './components/MapHeading'
import { EditorFooter } from './components/EditorFooter'
import { useStageEditor } from './useStageEditor'
import styles from './editor.module.css'
import { useState } from 'react'
import { MaterialsPage } from '../materials/MaterialsPage'
import { PeoplePage } from '../people/PeoplePage'
import { peopleActions } from '../people/peopleActions'
import { StageSettings } from './components/StageSettings'
import { MusicActions } from './components/MusicActions'
import { ShowOrder } from './components/ShowOrder'
import { useTransitions } from '../transitions/useTransitions'
import { TransitionEditor } from '../transitions/TransitionEditor'
import { PlayerRegistrationDialog } from '../people/PlayerRegistrationDialog'
import type { PlayerReference } from '../people/playerDraft'
import { IssuesPage } from '../issues/IssuesPage'
import { LibraryPage } from '../library/LibraryPage'

export function EditorPage() {
  const editor = useStageEditor()
  const [showNames, setShowNames] = useState(true)
  const [view, setView] = useState<
    'slides' | 'people' | 'materials' | 'order' | 'issues' | 'library'
  >(editor.library.initiallyEmpty ? 'library' : 'slides')
  const [pendingPlayers, setPendingPlayers] = useState<{
    instrumentId: string
    players: readonly PlayerReference[]
    names: string[]
  } | null>(null)
  const people = peopleActions(editor.updatePresentation)
  const transitions = useTransitions(
    editor.presentation,
    editor.updatePresentation,
  )
  const selectedSlideId =
    view !== 'slides'
      ? undefined
      : (transitions.selected?.id ?? editor.activeMapId ?? undefined)
  function openMap(id: string) {
    transitions.close()
    editor.selectMap(id)
    setView('slides')
  }
  function finishEditing() {
    try {
      editor.library.flush()
      setView('library')
    } catch (error) {
      editor.announce((error as Error).message)
    }
  }
  const header = (
    <PresentationHeader
      title={
        editor.library.state.activeId === null && view === 'library'
          ? 'Nenhuma apresentação aberta'
          : editor.title
      }
      onTitleChange={editor.setTitle}
      hasActive={editor.library.state.activeId !== null}
      libraryOpen={view === 'library'}
      onLibrary={() => {
        if (view === 'library') setView('slides')
        else finishEditing()
      }}
    />
  )
  if (view === 'library')
    return (
      <div className={styles.app}>
        {header}
        <main className={styles.workspace}>
          <LibraryPage
            library={editor.library}
            storageMessage={editor.cache.message}
            onOpened={() => {
              transitions.close()
              setPendingPlayers(null)
              setView('slides')
            }}
            onReview={() => {
              transitions.close()
              setPendingPlayers(null)
              setView('issues')
            }}
          />
        </main>
      </div>
    )

  return (
    <div className={styles.app}>
      <a className={styles.skip} href="#workspace">
        Ir para o mapa de palco
      </a>
      {header}
      <div className={styles.layout}>
        <PresentationSidebar
          onAdd={() => {
            transitions.close()
            editor.addMusic(selectedSlideId)
            setView('slides')
          }}
          onAddTransition={() => {
            transitions.create(selectedSlideId)
            setView('slides')
          }}
          onMove={editor.moveSlide}
          onReorder={editor.reorderSlide}
          onReview={transitions.review}
          activeTransitionId={transitions.selected?.id ?? null}
          onTransition={(id) => {
            transitions.open(id)
            setView('slides')
          }}
          view={view}
          onMaterials={() => setView('materials')}
          onOrder={() => setView('order')}
          onPeople={() => setView('people')}
          onIssues={() => setView('issues')}
          presentation={editor.presentation}
          activeMapId={editor.activeMapId}
          onSelect={(id) => {
            openMap(id)
          }}
        />
        <main className={styles.workspace} id="workspace">
          <div className={styles.finishEditing}>
            <button type="button" onClick={finishEditing}>
              Concluir edição
            </button>
          </div>
          {pendingPlayers && (
            <PlayerRegistrationDialog
              names={pendingPlayers.names}
              onCancel={() => setPendingPlayers(null)}
              onConfirm={() => {
                editor.commitPlayers(
                  pendingPlayers.instrumentId,
                  pendingPlayers.players,
                )
                setPendingPlayers(null)
              }}
            />
          )}
          {editor.cache.message && (
            <div className={styles.fileActions} aria-live="polite">
              <p>{editor.cache.message}</p>
              {editor.cache.blocked && editor.cache.canReplace && (
                <button onClick={editor.cache.enable}>
                  Substituir cópia local pelos dados atuais
                </button>
              )}
            </div>
          )}
          {view === 'issues' ? (
            <IssuesPage
              key={editor.presentation.id}
              presentation={editor.presentation}
              onUpdate={editor.updatePresentation}
            />
          ) : view === 'people' ? (
            <PeoplePage
              presentation={editor.presentation}
              actions={people}
              onBack={() => setView('slides')}
            />
          ) : view === 'materials' ? (
            <MaterialsPage
              presentation={editor.presentation}
              onUpdate={editor.updatePresentation}
              onBack={() => setView('slides')}
            />
          ) : view === 'order' ? (
            <ShowOrder
              presentation={editor.presentation}
              onBack={() => setView('slides')}
              onAddEntry={() => {
                transitions.create(null)
                setView('slides')
              }}
              onOpen={(item) => {
                if (item.kind === 'map') openMap(item.id)
                else {
                  transitions.open(item.id)
                  setView('slides')
                }
              }}
            />
          ) : transitions.selected ? (
            <TransitionEditor
              key={transitions.selected.id}
              presentation={editor.presentation}
              transition={transitions.selected}
              onChange={transitions.change}
              onReview={transitions.review}
              onRemove={transitions.remove}
              onOpenMap={openMap}
            />
          ) : editor.page ? (
            <>
              <MapHeading song={editor.song} onSongChange={editor.setSong} />
              <MusicActions
                key={editor.activeMapId}
                song={editor.song}
                onDuplicate={editor.duplicateMusic}
                onRemove={editor.removeMusic}
              />
              <StageSettings
                key={'settings:' + editor.presentation.id + editor.activeMapId}
                stage={editor.page.stage}
                view={editor.page.stageView}
                onViewChange={editor.setStageView}
                onApply={editor.resizeStage}
              />
              <StageWorkspace
                key={editor.presentation.id + editor.activeMapId}
                editor={editor}
                showNames={showNames}
                onToggleNames={() => setShowNames((current) => !current)}
                onManage={() => setView('people')}
                onCommitPlayers={(instrumentId, players) => {
                  const names = [
                    ...new Set(
                      players.flatMap((player) =>
                        'name' in player ? [player.name] : [],
                      ),
                    ),
                  ]
                  if (names.length)
                    setPendingPlayers({ instrumentId, players, names })
                  else editor.commitPlayers(instrumentId, players)
                }}
              />
            </>
          ) : (
            <section>
              <h1>Apresentação sem mapas</h1>
              <p>Crie o primeiro mapa para começar a formação.</p>
              <button onClick={editor.createFirstMap}>
                Criar primeiro mapa
              </button>
            </section>
          )}
          <EditorFooter message={editor.message} />
        </main>
      </div>
    </div>
  )
}
