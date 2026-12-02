import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { importPresentation } from '../integrations/presentationFile'

export async function openLibrary() {
  if (!screen.queryByRole('heading', { name: 'Minhas apresentações' }))
    await userEvent.click(screen.getByRole('button', { name: 'Apresentações' }))
}
export async function importLibraryFile(source: string) {
  const result = importPresentation(source)
  if (result.status !== 'valid') throw new Error('Fixture inválida')
  await openLibrary()
  fireEvent.change(screen.getByLabelText('Importar apresentação'), {
    target: {
      files: [{ size: source.length, text: () => Promise.resolve(source) }],
    },
  })
  await screen.findByText(/Apresentação adicionada à biblioteca/)
  const names = screen.getAllByText(result.presentation.title, {
    selector: 'p',
  })
  const row = names.at(-1)!.parentElement!.parentElement!
  await userEvent.click(
    within(row).getByRole('button', { name: 'Abrir para editar' }),
  )
}
export async function openLibraryExport() {
  await openLibrary()
  const row = screen.getByText('Aberta', { selector: 'span' }).parentElement!
    .parentElement!.parentElement!
  await userEvent.click(within(row).getByRole('button', { name: /^Exportar$/ }))
}
