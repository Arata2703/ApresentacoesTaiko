import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { afterEach, expect, it, vi } from 'vitest'
import { download } from './download'
import {
  exportPresentation,
  exportEditablePresentation,
} from './exportPresentation'
import { importPresentation } from './presentationFile'
import { createIssue } from '../domain/presentation/issues'
import { presentationFixture } from '../test/presentationFixture'

vi.mock('./download', () => ({ download: vi.fn() }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

const font = await readFile(
  'node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff',
)
function availableFonts() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () => new Response(font)),
  )
}

it('baixa PDF do estado capturado, mesmo se os dados mudarem durante a geração', async () => {
  const p = presentationFixture()
  const original = presentationFixture()
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () => {
      await ready
      return new Response(font)
    }),
  )
  const exporting = exportPresentation(p)
  Object.assign(p, { title: 'Outro título' })
  Object.assign(p.people[0]!, { name: 'Outro nome' })
  release()
  await exporting
  const [blob, filename] = vi.mocked(download).mock.calls[0]!
  expect(filename).toBe('apresentacao-taiko.pdf')
  expect(blob.type).toBe('application/pdf')
  const pdf = await PDFDocument.load(await blob.arrayBuffer())
  expect(pdf.getTitle()).toBe(original.title)
  expect(pdf.getPageCount()).toBe(8)
  expect(download).toHaveBeenCalledTimes(1)
})

it('não inicia download se não conseguir carregar a fonte', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () => new Response('', { status: 404 })),
  )
  await expect(exportPresentation(presentationFixture())).rejects.toThrow(
    'carregar a fonte',
  )
  expect(download).not.toHaveBeenCalled()
})

it('recusa projeto inválido antes de buscar fontes ou abrir o destino ou gerar PDF', async () => {
  availableFonts()
  await expect(
    exportPresentation({ ...presentationFixture(), title: '' }),
  ).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
  expect(download).not.toHaveBeenCalled()
})

it('não baixa arquivo incompleto se a geração do PDF falhar', async () => {
  availableFonts()
  await expect(
    exportPresentation({ ...presentationFixture(), title: '太鼓' }),
  ).rejects.toThrow('caracteres sem suporte')
  expect(download).not.toHaveBeenCalled()
})

it('informa falha de download e permite repetir a exportação', async () => {
  availableFonts()
  vi.mocked(download).mockImplementationOnce(() => {
    throw new Error('Download indisponível')
  })
  await expect(exportPresentation(presentationFixture())).rejects.toThrow(
    'Download indisponível',
  )
  await expect(exportPresentation(presentationFixture())).resolves.toBe(true)
  expect(download).toHaveBeenCalledTimes(2)
})

it('baixa JSON reabrível com todos os dados e recusa estado inválido antes do download', async () => {
  const p = presentationFixture()
  await expect(
    exportEditablePresentation({ ...p, title: '' }),
  ).rejects.toThrow()
  expect(download).not.toHaveBeenCalled()
  expect(await exportEditablePresentation(p)).toBe(true)
  const [blob, name] = vi.mocked(download).mock.calls[0]!
  expect(name).toBe('apresentacao-taiko.json')
  expect(blob.type).toBe('application/json')
  expect(importPresentation(await blob.text())).toMatchObject({
    status: 'valid',
    presentation: p,
  })
})

it('insere pendências no PDF somente quando a opção está marcada', async () => {
  availableFonts()
  const p = createIssue(
    presentationFixture(),
    'issue',
    {
      title: 'Conferir instrumento',
      details: 'Confirmar transporte',
      mapId: null,
      personId: null,
    },
    '2026-12-02T12:00:00.000Z',
  )
  await exportPresentation({ ...p, includeIssuesInPdf: false })
  await exportPresentation({ ...p, includeIssuesInPdf: true })
  const without = await PDFDocument.load(
    await vi.mocked(download).mock.calls[0]![0].arrayBuffer(),
  )
  const withIssues = await PDFDocument.load(
    await vi.mocked(download).mock.calls[1]![0].arrayBuffer(),
  )
  expect(withIssues.getPageCount()).toBe(without.getPageCount() + 1)
  expect(p.includeIssuesInPdf).toBeUndefined()
})
