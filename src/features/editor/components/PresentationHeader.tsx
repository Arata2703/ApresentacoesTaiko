import styles from '../editor.module.css'

interface Props {
  title: string
  onTitleChange: (title: string) => void
  onLibrary: () => void
  libraryOpen?: boolean
  hasActive?: boolean
}
export function PresentationHeader(props: Props) {
  const { title, onTitleChange } = props
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <span className={styles.logo} aria-hidden="true">
          打
        </span>
        <span>
          taiko<span className={styles.brandDivider}>/</span>palco
        </span>
      </div>
      <div className={styles.projectHeading}>
        {props.libraryOpen ? (
          <span>{title}</span>
        ) : (
          <>
            <label className={styles.srOnly} htmlFor="presentation-title">
              Nome da apresentação
            </label>
            <input
              id="presentation-title"
              value={title}
              onChange={(event) => onTitleChange(event.target.value)}
              maxLength={80}
            />
          </>
        )}
      </div>
      <button
        type="button"
        onClick={props.onLibrary}
        disabled={props.libraryOpen && props.hasActive === false}
      >
        {props.libraryOpen ? 'Voltar ao editor' : 'Apresentações'}
      </button>
    </header>
  )
}
