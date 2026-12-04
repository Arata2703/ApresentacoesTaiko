import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import App from '../../../App'
import { StageSettings } from './StageSettings'
import { presentationFixture } from '../../../test/presentationFixture'
import { savePresentationCache } from '../../../integrations/presentationCache'
import { readLibrary } from '../../../integrations/presentationLibrary'

it('abre os três grupos recolhidos, atualiza grade e orientação automaticamente e preserva a formação ao recarregar', async () => {
  const p = presentationFixture()
  savePresentationCache(p, 'a')
  const app = render(<App />)
  expect(
    screen.getByText(/Configuração do palco/).closest('details'),
  ).not.toHaveAttribute('open')
  await userEvent.click(screen.getByText(/Configuração do palco/))
  for (const name of ['Dimensões', 'Grade', 'Orientação'])
    expect(screen.getByRole('group', { name })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Aplicar medidas' }),
  ).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Colunas'), { target: { value: '4' } })
  fireEvent.change(screen.getByLabelText('Linhas'), { target: { value: '3' } })
  expect(screen.getByText('Cada célula · 3 × 2,67 m')).toBeVisible()
  fireEvent.change(screen.getByLabelText('Colunas'), { target: { value: '0' } })
  expect(screen.getByRole('alert')).toHaveTextContent('1 a 20')
  fireEvent.change(screen.getByLabelText('Colunas'), { target: { value: '4' } })
  await userEvent.selectOptions(
    screen.getByLabelText('Frente do palco'),
    'bottom',
  )
  expect(
    within(screen.getByLabelText('Escala horizontal do palco'))
      .getAllByText(/m$/)
      .map((el) => el.textContent),
  ).toEqual(['12 m', '6 m', '0 m'])
  await waitFor(() =>
    expect(readLibrary().state.entries[0]!.presentation.stageView).toEqual({
      columns: 4,
      rows: 3,
      front: 'bottom',
    }),
  )
  expect(readLibrary().state.entries[0]!.presentation.maps).toEqual(p.maps)
  app.unmount()
  render(<App />)
  await userEvent.click(screen.getByText(/Configuração do palco/))
  expect(screen.getByLabelText('Frente do palco')).toHaveValue('bottom')
  expect(screen.getByLabelText('Colunas')).toHaveValue(4)
})

it('move pelo teclado na direção visual invertida e alinha aos limites visíveis sem alterar a rotação física', async () => {
  const p = {
    ...presentationFixture(),
    stageView: { columns: 4, rows: 3, front: 'bottom' as const },
  }
  savePresentationCache(p, 'a')
  render(<App />)
  const instrument = screen.getByRole('button', { name: /Okedo, tocador/ })
  await userEvent.click(instrument)
  await userEvent.keyboard('{ArrowRight}')
  expect(screen.getByLabelText('Horizontal · m')).toHaveValue(3.15)
  expect(screen.getByRole('slider')).toHaveValue('315')
  await userEvent.click(screen.getByRole('button', { name: 'À esquerda' }))
  expect(
    Number((screen.getByLabelText('Horizontal · m') as HTMLInputElement).value),
  ).toBeGreaterThan(11)
})

it('informa falha ao confirmar redução e mantém a configuração editável', async () => {
  const { StageResizeConflict } =
    await import('../../../domain/presentation/maps')
  const onApply = vi
    .fn()
    .mockImplementationOnce(() => {
      throw new StageResizeConflict([{ id: 'a', title: 'Ibuki' }])
    })
    .mockImplementationOnce(() => {
      throw Error('Kumi não cabe')
    })
  render(
    <StageSettings
      stage={{ width: 10, depth: 6 }}
      view={{ columns: 4, rows: 3, front: 'top' }}
      onApply={onApply}
      onViewChange={vi.fn()}
    />,
  )
  await userEvent.click(screen.getByText(/Configuração do palco/))
  fireEvent.change(screen.getByLabelText('Largura do palco · m'), {
    target: { value: '1' },
  })
  fireEvent.blur(screen.getByLabelText('Largura do palco · m'))
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Kumi não cabe')
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})
