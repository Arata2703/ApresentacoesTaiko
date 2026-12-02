import regular from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url'
import bold from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff?url'
import italic from '@fontsource/noto-sans/files/noto-sans-latin-400-italic.woff?url'
import boldItalic from '@fontsource/noto-sans/files/noto-sans-latin-700-italic.woff?url'
import type { Presentation } from '../domain/presentation/model'
import { saveFile } from './saveFile'
import { serializePresentation } from './presentationFile'

async function loadFont(url: string) {
  const response = await fetch(url)
  if (!response.ok)
    throw new Error(
      'Não foi possível carregar a fonte do PDF. Tente novamente.',
    )
  return new Uint8Array(await response.arrayBuffer())
}

export async function exportPresentation(presentation: Presentation) {
  const project = serializePresentation(presentation)
  // Capture the export before the picker or PDF generation can yield to edits.
  const snapshot = JSON.parse(project) as { presentation: Presentation }
  return saveFile(
    'apresentacao-taiko.pdf',
    'application/pdf',
    'pdf',
    async () => {
      const [{ createPresentationPdf }, fonts] = await Promise.all([
        import('./presentationPdf'),
        Promise.all([
          loadFont(regular),
          loadFont(bold),
          loadFont(italic),
          loadFont(boldItalic),
        ]),
      ])
      const bytes = await createPresentationPdf(snapshot.presentation, fonts)
      return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
    },
  )
}

export async function exportEditablePresentation(presentation: Presentation) {
  const source = serializePresentation(presentation)
  return saveFile(
    'apresentacao-taiko.json',
    'application/json',
    'json',
    async () => new Blob([source], { type: 'application/json' }),
  )
}
