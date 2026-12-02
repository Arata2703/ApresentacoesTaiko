import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { LibraryExport } from './LibraryExport'
import {
  exportEditablePresentation,
  exportPresentation,
} from '../../integrations/exportPresentation'
import { presentationFixture } from '../../test/presentationFixture'
import { createIssue, setIssueResolved } from '../../domain/presentation/issues'
import { savePresentationCache } from '../../integrations/presentationCache'
import { readLibrary } from '../../integrations/presentationLibrary'
import App from '../../App'

vi.mock('../../integrations/exportPresentation', () => ({
  exportPresentation: vi.fn(),
  exportEditablePresentation: vi.fn(),
}))
afterEach(() => vi.resetAllMocks())
const p = presentationFixture()
const withIssue = createIssue(
  p,
  'issue',
  { title: 'Conferir oodaiko', details: '', mapId: null, personId: null },
  '2026-12-02T12:00:00.000Z',
)

it('avisa das pendências ao abrir e exporta JSON ou PDF com a opção escolhida sem outra confirmação', async () => {
  const close = vi.fn()
  const review = vi.fn()
  const view = render(
    <LibraryExport
      presentation={withIssue}
      onClose={close}
      onReview={review}
    />,
  )
  expect(screen.getByText(/Há 1 pendência/)).toBeVisible()
  await userEvent.click(
    screen.getByRole('button', { name: 'Revisar pendências' }),
  )
  expect(review).toHaveBeenCalledTimes(1)
  await userEvent.click(screen.getByLabelText('Inserir pendências no PDF'))
  await userEvent.click(
    screen.getByRole('button', { name: 'Exportar mesmo assim' }),
  )
  expect(exportPresentation).toHaveBeenCalledWith({
    ...withIssue,
    includeIssuesInPdf: true,
  })
  expect(close).toHaveBeenLastCalledWith('PDF exportado.')
  expect(withIssue.includeIssuesInPdf).toBeUndefined()
  view.unmount()
  render(
    <LibraryExport
      presentation={{ ...withIssue, includeIssuesInPdf: true }}
      onClose={close}
      onReview={review}
    />,
  )
  expect(screen.getByLabelText('Inserir pendências no PDF')).toBeChecked()
  await userEvent.click(screen.getByLabelText('Inserir pendências no PDF'))
  await userEvent.click(
    screen.getByRole('button', { name: 'Exportar mesmo assim' }),
  )
  expect(exportPresentation).toHaveBeenLastCalledWith({
    ...withIssue,
    includeIssuesInPdf: false,
  })
  await userEvent.click(
    screen.getByRole('button', { name: 'Baixar editável (.json)' }),
  )
  expect(exportEditablePresentation).toHaveBeenCalledWith({
    ...withIssue,
    includeIssuesInPdf: true,
  })
  expect(close).toHaveBeenLastCalledWith('Arquivo editável salvo.')
})

it.each(['ausentes', 'resolvidas'] as const)(
  'oferece exportação direta sem aviso para pendências %s',
  async (kind) => {
    const presentation =
      kind === 'ausentes'
        ? p
        : setIssueResolved(withIssue, 'issue', true, '2026-12-02T13:00:00.000Z')
    const close = vi.fn()
    render(
      <LibraryExport
        presentation={presentation}
        onClose={close}
        onReview={vi.fn()}
      />,
    )
    expect(
      screen.queryByLabelText('Inserir pendências no PDF'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Revisar pendências' }),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }))
    expect(exportPresentation).toHaveBeenCalledWith({
      ...presentation,
      includeIssuesInPdf: false,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(close).toHaveBeenLastCalledWith()
  },
)

it('mantém a janela ocupada durante a geração e permite tentar de novo após cancelar o destino', async () => {
  let finish!: (value: boolean) => void
  vi.mocked(exportPresentation).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const close = vi.fn()
  render(<LibraryExport presentation={p} onClose={close} onReview={vi.fn()} />)
  await userEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }))
  expect(screen.getByRole('status')).toHaveTextContent('Escolha o destino')
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
  expect(close).not.toHaveBeenCalled()
  await act(async () => finish(false))
  expect(screen.getByRole('status')).toHaveTextContent('Exportação cancelada')
  vi.mocked(exportPresentation).mockResolvedValue(true)
  await userEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }))
  expect(close).toHaveBeenCalledWith('PDF exportado.')
})

it.each([new Error('Falha ao salvar'), 'falha desconhecida'])(
  'informa falha, preserva a janela e permite nova tentativa: %s',
  async (failure) => {
    vi.mocked(exportEditablePresentation)
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(true)
    const close = vi.fn()
    render(
      <LibraryExport presentation={p} onClose={close} onReview={vi.fn()} />,
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Baixar editável (.json)' }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      failure instanceof Error ? failure.message : 'Não foi possível exportar',
    )
    expect(close).not.toHaveBeenCalled()
    await userEvent.click(
      screen.getByRole('button', { name: 'Baixar editável (.json)' }),
    )
    expect(close).toHaveBeenCalledWith('Arquivo editável salvo.')
  },
)

it('conclui a edição sem bloquear alterações futuras e revisa o projeto escolhido na biblioteca', async () => {
  savePresentationCache(withIssue, 'a')
  render(<App />)
  expect(
    screen.queryByRole('region', { name: 'Arquivos da apresentação' }),
  ).not.toBeInTheDocument()
  await userEvent.clear(screen.getByLabelText('Nome da música'))
  await userEvent.type(
    screen.getByLabelText('Nome da música'),
    'Ibuki revisado',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Concluir edição' }))
  expect(readLibrary().state.entries[0]!.presentation.maps[0]!.title).toBe(
    'Ibuki revisado',
  )
  await userEvent.click(
    screen.getByRole('button', { name: '+ Nova apresentação' }),
  )
  await userEvent.type(screen.getByLabelText('Nome da apresentação'), 'Outra')
  await userEvent.click(
    screen.getByRole('button', { name: 'Criar apresentação' }),
  )
  const original = screen.getByText(p.title, { selector: 'p' }).parentElement!
    .parentElement!
  await userEvent.click(
    within(original).getByRole('button', { name: 'Exportar' }),
  )
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Há 1 pendência')
  await userEvent.click(
    screen.getByRole('button', { name: 'Revisar pendências' }),
  )
  expect(screen.getByRole('heading', { name: 'Pendências' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Conferir oodaiko' })).toBeVisible()
  expect(screen.getByLabelText('Nome da apresentação')).toHaveValue(p.title)
  await userEvent.click(
    screen.getByRole('button', { name: 'Abrir mapa Ibuki revisado' }),
  )
  await userEvent.clear(screen.getByLabelText('Nome da música'))
  await userEvent.type(screen.getByLabelText('Nome da música'), 'Ibuki final')
  await userEvent.click(screen.getByRole('button', { name: 'Concluir edição' }))
  expect(readLibrary().state.entries[0]!.presentation.maps[0]!.title).toBe(
    'Ibuki final',
  )
}, 15000)

it('mantém o projeto ativo e informa falha ao revisar sem conseguir abrir o projeto escolhido', async () => {
  savePresentationCache(withIssue, 'a')
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Concluir edição' }))
  await userEvent.click(screen.getByRole('button', { name: /^Exportar$/ }))
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('quota')
    })
  await userEvent.click(
    screen.getByRole('button', { name: 'Revisar pendências' }),
  )
  expect(
    within(screen.getByRole('alertdialog')).getByRole('alert'),
  ).toHaveTextContent('preservados')
  write.mockRestore()
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})
