import { PDFDocument, StandardFonts } from 'pdf-lib'
import { expect, it, vi } from 'vitest'
import { drawStage } from './pdfStage'
import { presentationFixture } from '../test/presentationFixture'
import { iconPng } from '../test/iconPng'

it.each(['top', 'bottom'] as const)(
  'desenha a grade e os ícones na orientação %s sem alterar a formação',
  async (front) => {
    const p = presentationFixture(),
      original = p.maps[0]!,
      item = original.instruments[0]!
    const map = {
      ...original,
      instruments: [
        item,
        {
          ...item,
          id: 'custom',
          customInstrumentId: 'custom',
          position: { x: 7, y: 4 },
          rotation: 0,
        },
      ],
    }
    const pdf = await PDFDocument.create(),
      page = pdf.addPage([500, 400])
    const font = await pdf.embedFont(StandardFonts.Helvetica),
      image = await pdf.embedPng(iconPng)
    const lines = vi.spyOn(page, 'drawLine'),
      paths = vi.spyOn(page, 'drawSvgPath'),
      images = vi.spyOn(page, 'drawImage'),
      text = vi.spyOn(page, 'drawText')
    drawStage(
      page,
      [font, font, font, font],
      map,
      {
        people: p.people,
        images: new Map([['custom', image]]),
        stageView: { columns: 4, rows: 3, front },
      },
      { x: 0, y: 40, width: 400, height: 240 },
      'Sem mapa',
    )
    const grid = lines.mock.calls.filter(([opts]) => opts?.thickness === 0.5)
    expect(grid).toHaveLength(5)
    expect(paths.mock.calls[0]![1]).toMatchObject({
      x: front === 'top' ? 117.5 : 282.5,
      y: front === 'top' ? 235 : 85,
      rotate: { angle: front === 'top' ? -315 : -135 },
    })
    expect(images.mock.calls[0]![1]!.rotate!.angle).toBeCloseTo(
      front === 'top' ? 0 : -180,
    )
    expect(
      text.mock.calls.some(([label]) => label === 'Célula: 3 × 2,67 m'),
    ).toBe(true)
    expect(
      text.mock.calls.find(([label]) => label === 'FRENTE DO PALCO')![1]!.y,
    ).toBe(front === 'top' ? 270 : 43)
    expect(p.maps[0]).toBe(original)
    expect(original.instruments[0]!.rotation).toBe(315)
    expect((await PDFDocument.load(await pdf.save())).getPageCount()).toBe(1)
  },
)
