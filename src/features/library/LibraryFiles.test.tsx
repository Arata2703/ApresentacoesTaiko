import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { download } from '../../integrations/download'
import { exportPresentation } from '../../integrations/exportPresentation'
import {
  importPresentation,
  serializePresentation,
} from '../../integrations/presentationFile'
import { serializeMap } from '../../integrations/mapFile'
import { presentationFixture } from '../../test/presentationFixture'
import { addPlayerToSelected } from '../../test/addPlayer'
import { deleteStageSelection } from '../../test/deleteStageSelection'
import {
  importLibraryFile,
  openLibrary,
  openLibraryExport,
} from '../../test/libraryFiles'
import { readLibrary } from '../../integrations/presentationLibrary'

vi.mock('../../integrations/download', () => ({ download: vi.fn() }))
vi.mock('../../integrations/exportPresentation', async (original) => ({
  ...(await original<typeof import('../../integrations/exportPresentation')>()),
  exportPresentation: vi.fn(),
}))
afterEach(() => vi.resetAllMocks())

async function backup() {
  await openLibraryExport()
  await userEvent.click(
    screen.getByRole('button', { name: 'Baixar editável (.json)' }),
  )
  await screen.findByText('Arquivo editável salvo.')
  const blob = vi.mocked(download).mock.calls.at(-1)![0]
  const source = await blob.text()
  const result = importPresentation(source)
  if (result.status !== 'valid') throw Error('Backup inválido')
  return { source, p: result.presentation }
}

it('edita, baixa JSON, reimporta e exporta PDF preservando nomes, posição, rotação e medidas', async () => {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar Okedo' }))
  await addPlayerToSelected('Ana Silva')
  fireEvent.change(screen.getByLabelText('Horizontal · m'), {
    target: { value: '3.25' },
  })
  fireEvent.change(screen.getByLabelText('Profundidade · m'), {
    target: { value: '4' },
  })
  fireEvent.change(screen.getByRole('slider'), { target: { value: '135' } })
  await userEvent.clear(screen.getByLabelText('Nome da apresentação'))
  await userEvent.type(
    screen.getByLabelText('Nome da apresentação'),
    'Festival',
  )
  await userEvent.clear(screen.getByLabelText('Nome da música'))
  await userEvent.type(screen.getByLabelText('Nome da música'), 'Ibuki')
  const saved = await backup()
  expect(saved.p.maps[0]!.instruments[0]).toMatchObject({
    baseId: 'okedo-suwaridai',
    position: { x: 3.25, y: 4 },
    rotation: 135,
  })
  expect(saved.p.people[0]!.name).toBe('Ana Silva')
  await userEvent.click(
    screen.getByRole('button', { name: 'Voltar ao editor' }),
  )
  await deleteStageSelection()
  await importLibraryFile(saved.source)
  await userEvent.click(
    screen.getByRole('button', { name: /Okedo, tocador Ana Silva/ }),
  )
  expect(screen.getByLabelText('Horizontal · m')).toHaveValue(3.25)
  expect(screen.getByLabelText('Profundidade · m')).toHaveValue(4)
  expect(screen.getByRole('slider')).toHaveValue('135')
  expect(screen.getByLabelText('Nome da música')).toHaveValue('Ibuki')
  await openLibraryExport()
  await userEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }))
  expect(exportPresentation).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'Festival',
      people: expect.arrayContaining([
        expect.objectContaining({ name: 'Ana Silva' }),
      ]),
      maps: expect.arrayContaining([
        expect.objectContaining({
          title: 'Ibuki',
          instruments: expect.arrayContaining([
            expect.objectContaining({
              position: { x: 3.25, y: 4 },
              rotation: 135,
            }),
          ]),
        }),
      ]),
    }),
  )
}, 15000)

it('abre formato completo e preserva pessoas, bases, transições, materiais e sequência no backup', async () => {
  render(<App />)
  const p = presentationFixture()
  await importLibraryFile(serializePresentation(p))
  await userEvent.click(
    screen.getByRole('button', { name: 'Abrir mapa Ibuki' }),
  )
  expect(screen.getByLabelText('Palco de 12 por 8 metros')).toBeVisible()
  await userEvent.click(
    screen.getByRole('button', { name: /Okedo, tocador Ana\/João/ }),
  )
  expect(screen.getByRole('checkbox', { name: 'Ana · pessoa 1' })).toBeChecked()
  expect(
    screen.getByRole('checkbox', { name: 'João · pessoa 2' }),
  ).toBeChecked()
  expect(screen.getByText('Okedo Eitetsu', { exact: true })).toBeVisible()
  fireEvent.change(screen.getByLabelText('Horizontal · m'), {
    target: { value: '7' },
  })
  const saved = await backup()
  expect(saved.p.transitions).toEqual(p.transitions)
  expect(saved.p.materials).toEqual(p.materials)
  expect(saved.p.people).toEqual(p.people)
  expect(saved.p.sequence).toEqual(p.sequence)
  expect(saved.p.maps[0]!.instruments[0]!.position.x).toBe(7)
  expect(saved.p.maps[1]).toEqual(p.maps[1])
})

it('informa a conversão do mapa legado e mantém o tocador editável', async () => {
  render(<App />)
  await openLibrary()
  const source = serializeMap({
    title: 'Mostra Japão',
    song: 'Ibuki',
    instruments: [
      { id: 'a', kind: 'shime', player: 'João', x: 3, y: 4, rotation: 90 },
    ],
  })
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: {
      files: [{ size: source.length, text: () => Promise.resolve(source) }],
    },
  })
  expect(await screen.findByText(/Mapa M02 convertido/)).toBeVisible()
  const row = screen.getByText('Mostra Japão', { selector: 'p' }).parentElement!
    .parentElement!
  await userEvent.click(
    within(row).getByRole('button', { name: 'Abrir para editar' }),
  )
  await userEvent.click(
    screen.getByRole('button', { name: /Shime, tocador João/ }),
  )
  await userEvent.click(
    screen.getByRole('button', { name: 'Gerenciar integrantes' }),
  )
  await userEvent.dblClick(
    screen.getByRole('button', { name: 'Editar nome de João (pessoa 1)' }),
  )
  await userEvent.type(
    screen.getByLabelText('Novo nome de João (pessoa 1)'),
    ' Silva',
  )
  await userEvent.keyboard('{Enter}')
  await userEvent.click(
    screen.getByRole('button', { name: 'Abrir mapa Ibuki' }),
  )
  expect(
    screen.getByRole('button', { name: /Shime, tocador João Silva/ }),
  ).toBeVisible()
})

it('permite backup e exportação de uma apresentação sem mapas após concluir a edição em integrantes', async () => {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Integrantes' }))
  await userEvent.click(screen.getByRole('button', { name: 'Concluir edição' }))
  await userEvent.click(
    screen.getByRole('button', { name: '+ Nova apresentação' }),
  )
  await userEvent.type(screen.getByLabelText('Nome da apresentação'), 'Vazia')
  await userEvent.click(
    screen.getByRole('button', { name: 'Criar apresentação' }),
  )
  const saved = await backup()
  expect(saved.p.maps).toEqual([])
  await openLibraryExport()
  await userEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }))
  expect(exportPresentation).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Vazia', maps: [] }),
  )
})

it('informa falha na importação sem acrescentar ou substituir projetos quando não há espaço', async () => {
  render(<App />)
  await openLibrary()
  const before = readLibrary().state
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw Error('quota')
    })
  const source = serializePresentation(presentationFixture())
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: {
      files: [{ size: source.length, text: () => Promise.resolve(source) }],
    },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('preservados')
  write.mockRestore()
  expect(readLibrary().state).toEqual(before)
})
