import { download } from './download'

interface FileDestination {
  createWritable(): Promise<{
    write(blob: Blob): Promise<void>
    close(): Promise<void>
    abort(): Promise<void>
  }>
}
type SavePicker = (options: {
  suggestedName: string
  types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<FileDestination>

/** Ask for the destination during the click, before asynchronous PDF generation. */
export async function saveFile(
  filename: string,
  mime: string,
  extension: string,
  generate: () => Promise<Blob>,
): Promise<boolean> {
  const picker = (window as Window & { showSaveFilePicker?: SavePicker })
    .showSaveFilePicker
  let destination: FileDestination | undefined
  if (picker) {
    try {
      destination = await picker.call(window, {
        suggestedName: filename,
        types: [
          {
            description: extension.toUpperCase(),
            accept: { [mime]: [`.${extension}`] },
          },
        ],
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError')
        return false
      throw error
    }
  }
  const blob = await generate()
  if (destination) {
    const writer = await destination.createWritable()
    try {
      await writer.write(blob)
      await writer.close()
    } catch (error) {
      await writer.abort().catch(() => {})
      throw error
    }
  } else download(blob, filename)
  return true
}
