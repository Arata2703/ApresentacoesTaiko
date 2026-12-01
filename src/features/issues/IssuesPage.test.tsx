import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import App from '../../App'
import type { Presentation } from '../../domain/presentation/model'
import { createIssue } from '../../domain/presentation/issues'
import { removeMap } from '../../domain/presentation/maps'
import { removePresentationPerson } from '../../domain/presentation/people'
import { presentationFixture } from '../../test/presentationFixture'
import {
  readPresentationCache,
  savePresentationCache,
} from '../../integrations/presentationCache'
import { IssuesPage } from './IssuesPage'
import { maxProjectBytes } from '../../integrations/presentationFile'

const at = '2026-11-26T12:00:00.000Z'
function fixture() {
  return createIssue(
    presentationFixture(),
    'issue',
    {
      title: 'Confirmar montagem',
      details: 'Manter passagem livre.',
      mapId: 'a',
      personId: 'ana',
    },
    at,
  )
}
function Harness({ initial }: { initial: Presentation }) {
  const [p, setP] = useState(initial)
  return <IssuesPage presentation={p} onUpdate={setP} />
}

it('mantém os dados e o formulário quando a alteração excede o limite do arquivo', async () => {
  const user = userEvent.setup()
  const p = fixture()
  const oversized = {
    ...p,
    transitions: p.transitions.map((item) => ({
      ...item,
      instructions: 'a'.repeat(maxProjectBytes),
    })),
  }
  render(<Harness initial={oversized} />)
  await user.click(screen.getByLabelText('Incluir pendências no PDF'))
  expect(screen.getByRole('status')).toHaveTextContent('5 MB')
  expect(screen.getByLabelText('Incluir pendências no PDF')).not.toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Confirmar montagem' }))
  await user.type(screen.getByLabelText('Detalhes'), ' Texto novo.')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByRole('alert')).toHaveTextContent('5 MB')
  expect(screen.getByLabelText('Detalhes')).toHaveValue(
    'Manter passagem livre. Texto novo.',
  )
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(screen.getByRole('button', { name: 'Confirmar montagem' }))
  expect(screen.getByLabelText('Detalhes')).toHaveValue(
    'Manter passagem livre.',
  )
})

it('acessa pelo menu, cria com vínculos e restaura a pendência e opção de PDF ao reabrir', async () => {
  const user = userEvent.setup()
  savePresentationCache(presentationFixture(), 'a')
  const app = render(<App />)
  await user.click(screen.getByRole('button', { name: /Pendências/ }))
  expect(screen.getByText('Nenhuma pendência aberta.')).toBeVisible()
  expect(screen.getByLabelText('Incluir pendências no PDF')).not.toBeChecked()
  await user.click(screen.getByRole('button', { name: '+ Nova pendência' }))
  await user.type(
    screen.getByLabelText('Pendência', { exact: true }),
    'Checar passagem',
  )
  await user.type(screen.getByLabelText('Detalhes'), 'Atrás do palco')
  await user.selectOptions(screen.getByLabelText('Música · opcional'), 'a')
  await user.selectOptions(
    screen.getByLabelText('Integrante · opcional'),
    'ana',
  )
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByText('Ibuki · Ana')).toBeVisible()
  await user.click(screen.getByLabelText('Incluir pendências no PDF'))
  await waitFor(() =>
    expect(readPresentationCache().data?.presentation).toMatchObject({
      includeIssuesInPdf: true,
      issues: [{ title: 'Checar passagem' }],
    }),
  )
  await user.click(screen.getByRole('button', { name: 'Abrir mapa Ibuki' }))
  expect(screen.getByLabelText('Nome da música')).toHaveValue('Ibuki')
  app.unmount()
  render(<App />)
  await user.click(screen.getByRole('button', { name: /Pendências/ }))
  expect(screen.getByRole('button', { name: 'Checar passagem' })).toBeVisible()
  expect(screen.getByLabelText('Incluir pendências no PDF')).toBeChecked()
}, 15000)

it('valida título e cancela criação ou edição sem modificar os dados salvos', async () => {
  const user = userEvent.setup()
  render(<Harness initial={fixture()} />)
  await user.click(screen.getByRole('button', { name: '+ Nova pendência' }))
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByRole('alert')).toHaveTextContent('1 a 120')
  await user.type(
    screen.getByLabelText('Pendência', { exact: true }),
    'Descartar',
  )
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(
    screen.queryByRole('button', { name: 'Descartar' }),
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Confirmar montagem' }))
  await user.clear(screen.getByLabelText('Pendência', { exact: true }))
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(
    screen.getByRole('button', { name: 'Confirmar montagem' }),
  ).toBeVisible()
})

it('edita, resolve e reabre mantendo histórico e separando abertas de resolvidas', async () => {
  const user = userEvent.setup()
  render(<Harness initial={fixture()} />)
  await user.click(screen.getByRole('button', { name: 'Resolvidas' }))
  expect(screen.getByText('Nenhuma pendência resolvida.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Abertas' }))
  await user.click(screen.getByRole('button', { name: 'Confirmar montagem' }))
  await user.clear(screen.getByLabelText('Pendência', { exact: true }))
  await user.type(
    screen.getByLabelText('Pendência', { exact: true }),
    'Montagem revisada',
  )
  await user.type(screen.getByLabelText('Detalhes'), ' Confirmado no ensaio.')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await user.click(screen.getByRole('button', { name: 'Montagem revisada' }))
  await user.click(screen.getByRole('button', { name: 'Resolver' }))
  expect(screen.getByRole('button', { name: 'Resolvidas' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await user.click(screen.getByRole('button', { name: 'Montagem revisada' }))
  expect(screen.getByLabelText('Detalhes')).toHaveValue(
    'Manter passagem livre. Confirmado no ensaio.',
  )
  expect(
    within(
      screen.getByRole('region', { name: 'Histórico da pendência' }),
    ).getByText(/Resolvida ·/),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Reabrir' }))
  await user.click(screen.getByRole('button', { name: 'Montagem revisada' }))
  expect(screen.getByText(/Reaberta ·/)).toBeVisible()
  expect(screen.getByText(/Dados atualizados ·/)).toBeVisible()
})

it('mostra vínculos removidos e permite preservar ou retirar esses vínculos ao editar', async () => {
  const user = userEvent.setup()
  const p = removeMap(removePresentationPerson(fixture(), 'ana'), 'a')
  render(<Harness initial={p} />)
  expect(
    screen.getByText('Ibuki (música removida) · Ana (integrante removido)'),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Confirmar montagem' }))
  expect(
    screen.getByRole('option', { name: 'Ibuki (removido)' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('option', { name: 'Ana (removido)' }),
  ).toBeInTheDocument()
  await user.type(screen.getByLabelText('Detalhes'), ' Rever logística.')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await user.click(screen.getByRole('button', { name: 'Confirmar montagem' }))
  await user.selectOptions(screen.getByLabelText('Música · opcional'), '')
  await user.selectOptions(screen.getByLabelText('Integrante · opcional'), '')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByText('Toda a apresentação')).toBeVisible()
})
