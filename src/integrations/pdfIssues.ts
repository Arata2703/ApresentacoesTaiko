import type { PDFPage } from 'pdf-lib'
import type { Presentation } from '../domain/presentation/model'
import { issueContext } from '../domain/presentation/issues'
import {
  drawInstructions,
  paginateInstructions,
  type Fonts,
} from './pdfInstructions'
import { pdfTextWidth } from './pdfText'

export function drawPdfIssues(
  p: Presentation,
  fonts: Fonts,
  addPage: (section: string, heading: string, subtitle: string) => PDFPage,
) {
  if (!p.includeIssuesInPdf) return
  for (const issue of p.issues ?? []) {
    const context = issueContext(p, issue)
    const paragraphs = [
      issue.title,
      ...issue.details.split('\n'),
      ...issue.history.map((entry) => {
        const action = {
          created: 'Criada',
          edited: 'Dados atualizados',
          resolved: 'Resolvida',
          reopened: 'Reaberta',
        }[entry.action]
        return `${action} · ${new Date(entry.at).toLocaleString('pt-BR')}`
      }),
    ]
    const blocks = paragraphs.map((text, index) => [
      { text, style: index === 0 ? (1 as const) : (0 as const) },
    ])
    const pages = paginateInstructions(blocks, 757, 370, (text, style) =>
      pdfTextWidth(fonts[style], text, 13),
    )
    pages.forEach((lines, index) => {
      const page = addPage(
        'PENDÊNCIAS MANUAIS',
        index ? 'Pendência · continuação' : 'Pendência',
        [issue.resolved ? 'Resolvida' : 'Aberta', context.music, context.person]
          .filter(Boolean)
          .join(' · '),
      )
      drawInstructions(page, lines, fonts, 42, 425)
    })
  }
}
