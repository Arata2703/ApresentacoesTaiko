import { PDFDocument, StandardFonts } from 'pdf-lib'
import { expect, it, vi } from 'vitest'
import { createIssue, setIssueResolved } from '../domain/presentation/issues'
import { createPresentation } from '../domain/presentation/presentation'
import { presentationFixture } from '../test/presentationFixture'
import { drawPdfIssues } from './pdfIssues'

it('omite pendências sem autorização ou quando não há questões', async () => {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const fonts = [font, font, font, font] as const
  const addPage = vi.fn(() => doc.addPage())
  drawPdfIssues(presentationFixture(), fonts, addPage)
  drawPdfIssues(
    { ...presentationFixture(), includeIssuesInPdf: true },
    fonts,
    addPage,
  )
  drawPdfIssues(
    { ...presentationFixture(), issues: [], includeIssuesInPdf: true },
    fonts,
    addPage,
  )
  expect(addPage).not.toHaveBeenCalled()
})

it('pagina texto completo e histórico de questões abertas e resolvidas como texto simples', async () => {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const labels: string[] = []
  const headings: string[] = []
  const addPage = (section: string, heading: string, subtitle: string) => {
    headings.push(`${section}: ${heading}: ${subtitle}`)
    const page = doc.addPage([841.89, 595.28])
    const draw = page.drawText.bind(page)
    vi.spyOn(page, 'drawText').mockImplementation((text, options) => {
      labels.push(text)
      draw(text, options)
    })
    return page
  }
  const at = '2026-11-27T12:00:00.000Z'
  let p = createIssue(
    presentationFixture(),
    'issue',
    {
      title: 'Confirmar',
      details: 'Linha longa de montagem e passagem.\n'.repeat(90) + '<fim>',
      mapId: 'a',
      personId: 'ana',
    },
    at,
  )
  p = setIssueResolved(p, 'issue', true, at)
  p = createIssue(
    p,
    'other',
    { title: 'Sem vínculo', details: '', mapId: null, personId: null },
    at,
  )
  drawPdfIssues(
    { ...p, includeIssuesInPdf: true },
    [font, font, font, font],
    addPage,
  )
  expect(headings.some((heading) => heading.includes('continuação'))).toBe(true)
  expect(
    headings.some((heading) => heading.includes('Resolvida · Ibuki · Ana')),
  ).toBe(true)
  expect(
    headings.some((heading) =>
      heading.includes('Aberta · Toda a apresentação'),
    ),
  ).toBe(true)
  expect(labels.join('')).toContain('<fim>')
  expect(labels.join('')).toContain('Resolvida')
  expect((await doc.save()).length).toBeGreaterThan(1000)
  expect(createPresentation('empty', 'Vazio').issues).toBeUndefined()
})
