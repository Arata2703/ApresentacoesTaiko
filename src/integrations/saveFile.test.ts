import { afterEach, expect, it, vi } from 'vitest'
import { saveFile } from './saveFile'
import { download } from './download'

vi.mock('./download', () => ({ download: vi.fn() }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})
const blob = new Blob(['PDF'])
it('abre o destino antes de gerar o arquivo e grava somente após geração bem-sucedida', async () => {
  const writer = {
    write: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    abort: vi.fn(),
  }
  const picker = vi
    .fn()
    .mockResolvedValue({ createWritable: vi.fn().mockResolvedValue(writer) })
  vi.stubGlobal('showSaveFilePicker', picker)
  const generate = vi.fn(async () => {
    expect(picker).toHaveBeenCalledWith({
      suggestedName: 'a.pdf',
      types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
    })
    return blob
  })
  const saving = saveFile('a.pdf', 'application/pdf', 'pdf', generate)
  expect(picker).toHaveBeenCalledTimes(1)
  expect(generate).not.toHaveBeenCalled()
  expect(await saving).toBe(true)
  expect(writer.write).toHaveBeenCalledWith(blob)
  expect(writer.close).toHaveBeenCalledTimes(1)
  expect(writer.abort).not.toHaveBeenCalled()
  expect(download).not.toHaveBeenCalled()
})
it('cancela a escolha sem gerar, gravar ou iniciar download', async () => {
  vi.stubGlobal(
    'showSaveFilePicker',
    vi.fn().mockRejectedValue(new DOMException('Cancelado', 'AbortError')),
  )
  const generate = vi.fn()
  expect(await saveFile('a.pdf', 'application/pdf', 'pdf', generate)).toBe(
    false,
  )
  expect(generate).not.toHaveBeenCalled()
  expect(download).not.toHaveBeenCalled()
})
it('usa download normal quando o navegador não oferece escolha de destino', async () => {
  expect(
    await saveFile('a.json', 'application/json', 'json', async () => blob),
  ).toBe(true)
  expect(download).toHaveBeenCalledWith(blob, 'a.json')
})
it.each(['picker', 'generate', 'create', 'write', 'close', 'abort'] as const)(
  'propaga falha sem anunciar sucesso nem baixar outro arquivo: %s',
  async (step) => {
    const failure = new Error('Falha original')
    const fail = () => Promise.reject(failure)
    const writer = {
      write: vi.fn(
        step === 'write' || step === 'abort' ? fail : async () => {},
      ),
      close: vi.fn(step === 'close' ? fail : async () => {}),
      abort: vi.fn(step === 'abort' ? fail : async () => {}),
    }
    const create = vi.fn(step === 'create' ? fail : async () => writer)
    vi.stubGlobal(
      'showSaveFilePicker',
      vi.fn(
        step === 'picker' ? fail : async () => ({ createWritable: create }),
      ),
    )
    await expect(
      saveFile(
        'a.pdf',
        'application/pdf',
        'pdf',
        step === 'generate' ? fail : async () => blob,
      ),
    ).rejects.toBe(failure)
    if (['write', 'close', 'abort'].includes(step))
      expect(writer.abort).toHaveBeenCalledTimes(1)
    else expect(writer.abort).not.toHaveBeenCalled()
    if (step === 'generate') expect(create).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
  },
)
