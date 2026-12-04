import { stagePoint } from '../../domain/presentation/stageView'
import type { CSSProperties } from 'react'
import type { projectMap } from '../editor/editorProjection'
import { InstrumentSymbol } from '../editor/components/InstrumentSymbol'
import styles from './transitions.module.css'

export function MapPreview({
  map,
  label,
  empty,
  onOpen,
}: {
  map: ReturnType<typeof projectMap>
  label: string
  empty: string
  onOpen: () => void
}) {
  const displayed =
    map?.instruments.map((item) => ({
      ...item,
      ...stagePoint({ x: item.x, y: item.y }, map.stage, map.stageView.front),
      rotation: item.rotation + (map.stageView.front === 'bottom' ? 180 : 0),
    })) ?? []
  return (
    <section className={styles.preview} aria-label={label}>
      <h2>{label}</h2>
      {map ? (
        <>
          <h3>{map.song}</h3>
          <p className={styles.caption}>
            {map.stageView.front === 'top'
              ? 'Frente do palco'
              : 'Fundo do palco'}{' '}
            · {map.stage.width} × {map.stage.depth} m
          </p>
          <div
            className={styles.stage}
            style={{
              aspectRatio: `${map.stage.width}/${map.stage.depth}`,
              backgroundSize: `${100 / map.stageView.columns}% ${100 / map.stageView.rows}%`,
            }}
          >
            {displayed.map((item) => (
              <div
                key={item.id}
                className={styles.instrument}
                style={
                  {
                    left: `${(100 * item.x) / map.stage.width}%`,
                    top: `${(100 * item.y) / map.stage.depth}%`,
                  } as CSSProperties
                }
              >
                <span style={{ transform: `rotate(${item.rotation}deg)` }}>
                  <InstrumentSymbol kind={item.kind} png={item.png} small />
                </span>
                {!map.kumis.some((k) => k.instrumentIds.includes(item.id)) && (
                  <span>{item.player || item.name}</span>
                )}
              </div>
            ))}
            {map.kumis.map((k) => {
              const items = displayed.filter((i) =>
                k.instrumentIds.includes(i.id),
              )
              return (
                <div
                  key={k.id}
                  className={styles.instrument}
                  style={{
                    left: `${((Math.min(...items.map((i) => i.x)) + Math.max(...items.map((i) => i.x))) / 2 / map.stage.width) * 100}%`,
                    top: `${(Math.max(...items.map((i) => i.y)) / map.stage.depth) * 100}%`,
                    paddingTop: 24,
                  }}
                >
                  <span>{items[0]!.player}</span>
                </div>
              )
            })}
            {!map.instruments.length && (
              <p className={styles.empty}>Mapa sem instrumentos</p>
            )}
          </div>
          <p className={styles.caption}>
            {map.stageView.front === 'top'
              ? 'Fundo do palco'
              : 'Frente do palco'}{' '}
            · referência automática
          </p>
          <button onClick={onOpen}>
            Editar {label.toLocaleLowerCase('pt-BR')}
          </button>
        </>
      ) : (
        <p className={styles.missing}>{empty}</p>
      )}
    </section>
  )
}
