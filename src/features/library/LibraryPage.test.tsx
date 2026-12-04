import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import App from '../../App'
import { presentationFixture } from '../../test/presentationFixture'
import { savePresentationCache } from '../../integrations/presentationCache'
import { libraryKey, readLibrary } from '../../integrations/presentationLibrary'
import { serializePresentation } from '../../integrations/presentationFile'

const p = presentationFixture()
const row = (title: string) =>
  screen.getByText(title, { selector: 'p' }).parentElement!.parentElement!
async function library(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Apresentações' }))
}
async function options(
  user: ReturnType<typeof userEvent.setup>,
  title: string,
  action: string,
) {
  await user.click(
    within(row(title)).getByRole('button', {
      name: `Opções de ${title}`,
    }),
  )
  await user.click(screen.getByRole('menuitem', { name: action }))
}
function upload(source: string, size = source.length) {
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: { files: [{ size, text: () => Promise.resolve(source) }] },
  })
}

it('migra a apresentação atual e alterna projetos sem perder edição ou mapa aberto', async () => {
  const user = userEvent.setup()
  savePresentationCache(p, 'a')
  const app = render(<App />)
  await user.click(screen.getByRole('button', { name: 'Abrir mapa Yatai' }))
  await user.clear(screen.getByLabelText('Nome da música'))
  await user.type(screen.getByLabelText('Nome da música'), 'Yatai revisado')
  await library(user)
  await user.click(screen.getByRole('button', { name: '+ Nova apresentação' }))
  await user.type(screen.getByLabelText('Nome da apresentação'), 'Escola')
  await user.click(screen.getByRole('button', { name: 'Criar apresentação' }))
  await user.click(
    within(row('Escola')).getByRole('button', { name: 'Abrir para editar' }),
  )
  expect(
    screen.getByRole('heading', {
      name: 'Apresentação sem mapas',
    }),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Criar primeiro mapa' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar Shime' }))
  await library(user)
  await user.click(
    within(row(p.title)).getByRole('button', { name: 'Abrir para editar' }),
  )
  expect(screen.getByLabelText('Nome da música')).toHaveValue('Yatai revisado')
  await waitFor(() => expect(readLibrary().state.activeId).toBe(p.id))
  app.unmount()
  render(<App />)
  expect(screen.getByLabelText('Nome da música')).toHaveValue('Yatai revisado')
  await library(user)
  await user.click(
    within(row('Escola')).getByRole('button', { name: 'Abrir para editar' }),
  )
  expect(
    screen.getByRole('button', { name: /Shime, sem tocador/ }),
  ).toBeVisible()
}, 15000)

it('valida nomes, cancela formulários e renomeia a apresentação aberta ou outra sem misturar dados', async () => {
  const user = userEvent.setup()
  savePresentationCache(p, 'a')
  render(<App />)
  await library(user)
  await user.click(screen.getByRole('button', { name: '+ Nova apresentação' }))
  await user.click(screen.getByRole('button', { name: 'Criar apresentação' }))
  expect(screen.getByRole('alert')).toHaveTextContent('1 a 80')
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await options(user, p.title, 'Renomear')
  await user.clear(screen.getByLabelText('Nome da apresentação'))
  await user.type(screen.getByLabelText('Nome da apresentação'), 'Festival')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByText('Nome atualizado.')).toBeVisible()
  await options(user, 'Festival', 'Duplicar')
  await options(user, 'Festival — cópia', 'Renomear')
  await user.clear(screen.getByLabelText('Nome da apresentação'))
  await user.type(screen.getByLabelText('Nome da apresentação'), 'Ensaio')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await user.click(
    within(row('Festival')).getByRole('button', {
      name: 'Opções de Festival',
    }),
  )
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Voltar ao editor' }))
  expect(screen.getByLabelText('Nome da apresentação')).toHaveValue('Festival')
  expect(
    readLibrary().state.entries.map((entry) => entry.presentation.title),
  ).toEqual(['Festival', 'Ensaio'])
}, 15000)

it('confirma exclusões, preserva cancelamento e mantém biblioteca vazia após recarregar', async () => {
  const user = userEvent.setup()
  savePresentationCache(p, 'a')
  const app = render(<App />)
  await library(user)
  await options(user, p.title, 'Duplicar')
  const records = readLibrary().state.entries
  expect(records[0]!.presentation.maps[0]!.id).not.toBe(
    records[1]!.presentation.maps[0]!.id,
  )
  await options(user, p.title + ' — cópia', 'Excluir')
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Cancelar',
    }),
  )
  expect(readLibrary().state.entries).toHaveLength(2)
  for (const title of [p.title + ' — cópia', p.title]) {
    await options(user, title, 'Excluir')
    await user.click(
      screen.getByRole('button', { name: 'Excluir apresentação' }),
    )
  }
  expect(
    screen.getByRole('button', { name: 'Voltar ao editor' }),
  ).toBeDisabled()
  expect(screen.getByText(/Nenhuma apresentação salva/)).toBeVisible()
  app.unmount()
  render(<App />)
  expect(
    screen.getByRole('heading', { name: 'Minhas apresentações' }),
  ).toBeVisible()
  expect(readLibrary().state.entries).toEqual([])
  upload(serializePresentation(p))
  await screen.findByText('Apresentação adicionada à biblioteca.')
  await user.click(
    within(row(p.title)).getByRole('button', { name: 'Abrir para editar' }),
  )
  expect(screen.getByLabelText('Nome da apresentação')).toHaveValue(p.title)
}, 15000)

it('importa cópias independentes e informa arquivo inválido, excessivo ou ilegível', async () => {
  const user = userEvent.setup()
  savePresentationCache(p, 'a')
  render(<App />)
  await library(user)
  await user.click(screen.getByRole('button', { name: 'Importar arquivo' }))
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: { files: [] },
  })
  upload('invalid')
  await screen.findByRole('alert')
  upload('{}', 5_000_001)
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('5 MB'),
  )
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: {
      files: [
        { size: 1, text: () => Promise.reject(new Error('Falha ao ler')) },
      ],
    },
  })
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao ler'),
  )
  upload(serializePresentation(p))
  await screen.findByText('Apresentação adicionada à biblioteca.')
  const entries = readLibrary().state.entries
  expect(entries).toHaveLength(2)
  expect(entries[0]!.presentation.id).not.toBe(entries[1]!.presentation.id)
  expect(readLibrary().state.activeId).toBe(p.id)
}, 15000)

it('preserva a apresentação aberta ao falhar gravação e mantém exclusão disponível para tentar novamente', async () => {
  const user = userEvent.setup()
  savePresentationCache(p, 'a')
  render(<App />)
  await library(user)
  const raw = localStorage.getItem(libraryKey)
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('quota')
    })
  await user.click(screen.getByRole('button', { name: '+ Nova apresentação' }))
  await user.type(screen.getByLabelText('Nome da apresentação'), 'Sem espaço')
  await user.click(screen.getByRole('button', { name: 'Criar apresentação' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'projetos salvos foram preservados',
  )
  expect(screen.getByLabelText('Nome da apresentação')).toHaveValue(
    'Sem espaço',
  )
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await options(user, p.title, 'Excluir')
  await user.click(screen.getByRole('button', { name: 'Excluir apresentação' }))
  expect(screen.getByRole('alertdialog')).toBeVisible()
  expect(
    within(screen.getByRole('alertdialog')).getByRole('alert'),
  ).toHaveTextContent('preservados')
  write.mockRestore()
  expect(localStorage.getItem(libraryKey)).toBe(raw)
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(screen.getByRole('button', { name: 'Voltar ao editor' }))
  await waitFor(() => expect(readLibrary().state.entries).toHaveLength(1))
  const failing = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('quota')
    })
  await user.click(screen.getByRole('button', { name: 'Apresentações' }))
  expect(screen.getByLabelText('Nome da apresentação')).toHaveValue(p.title)
  expect(
    screen.getAllByText(/Não foi possível salvar a biblioteca/).length,
  ).toBeGreaterThan(0)
  failing.mockRestore()
}, 15000)

it('ignora leitura de arquivo que termina depois de sair da biblioteca', async () => {
  const user = userEvent.setup()
  render(<App />)
  await library(user)
  let finish!: (value: string) => void
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: {
      files: [
        {
          size: 10,
          text: () =>
            new Promise<string>((resolve) => {
              finish = resolve
            }),
        },
      ],
    },
  })
  expect(screen.getByRole('button', { name: 'Importando…' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Voltar ao editor' }))
  await act(async () => finish(serializePresentation(p)))
  expect(readLibrary().state.entries).toHaveLength(1)
  expect(screen.getByLabelText('Nome da apresentação')).toHaveValue(
    'Minha apresentação',
  )
})
