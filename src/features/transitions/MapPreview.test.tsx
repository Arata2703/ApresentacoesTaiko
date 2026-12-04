import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi } from 'vitest'
import { presentationFixture } from '../../test/presentationFixture'
import { addMapInstrument } from '../../domain/presentation/maps'
import { changeKumi, createKumi } from '../../domain/presentation/kumi'
import { projectMap } from '../editor/editorProjection'
import { MapPreview } from './MapPreview'
it('prévia da transição mostra somente o integrante do Kumi e abre seu mapa', async () => {
  const p = changeKumi(
    createKumi(
      addMapInstrument(presentationFixture(), 'a', 's', 'shime'),
      'a',
      'k',
      ['drum', 's'],
    ),
    'a',
    'k',
    { name: 'Dupla' },
  )
  const onOpen = vi.fn()
  render(
    <MapPreview
      map={projectMap(p, 'a')}
      label="Antes"
      empty="Sem mapa"
      onOpen={onOpen}
    />,
  )
  expect(screen.queryByText('Dupla')).not.toBeInTheDocument()
  expect(screen.getAllByText('Ana/João')).toHaveLength(1)
  await userEvent.click(screen.getByRole('button'))
  expect(onOpen).toHaveBeenCalledOnce()
})

it('mostra a prévia com frente embaixo, mantém o integrante do Kumi legível e abre o mapa correto', async () => {
  let p = addMapInstrument(presentationFixture(), 'a', 'shime', 'shime')
  p = createKumi(p, 'a', 'kumi', ['drum', 'shime'])
  const open = vi.fn()
  render(
    <MapPreview
      map={projectMap(
        { ...p, stageView: { columns: 4, rows: 3, front: 'bottom' } },
        'a',
      )}
      label="Mapa anterior"
      empty="Sem mapa"
      onOpen={open}
    />,
  )
  expect(screen.getByText('Fundo do palco · 12 × 8 m')).toBeVisible()
  expect(
    screen.getByText('Frente do palco · referência automática'),
  ).toBeVisible()
  expect(screen.getByText('Ana/João')).toBeVisible()
  await userEvent.click(
    screen.getByRole('button', { name: 'Editar mapa anterior' }),
  )
  expect(open).toHaveBeenCalledTimes(1)
  expect(p.maps[0]!.instruments[0]!.rotation).toBe(315)
})
