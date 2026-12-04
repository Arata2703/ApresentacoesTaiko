import { defaultStageView, stagePoint } from '../domain/presentation/stageView'
import { rgb, type PDFImage, type PDFPage } from 'pdf-lib'
import type { MusicMap, Presentation } from '../domain/presentation/model'
import { customInstrumentFor } from '../domain/presentation/customInstruments'
import { getInstrumentType } from '../domain/stage'
import type { Fonts } from './pdfInstructions'
import { pdfTextWidth } from './pdfText'
import { drawPdfInstrument, drawPdfInstrumentImage } from './pdfInstrument'

export type StagePdfCatalog = Pick<
  Presentation,
  'people' | 'customInstruments' | 'stageView'
> & {
  images: ReadonlyMap<string, PDFImage>
}

export const navy = rgb(0.063, 0.09, 0.275)
export const muted = rgb(0.28, 0.34, 0.46)
export const rule = rgb(0.79, 0.83, 0.9)
export const soft = rgb(0.93, 0.95, 0.98)

export function drawLabel(
  page: PDFPage,
  fonts: Fonts,
  text: string,
  x: number,
  y: number,
  width: number,
  size: number,
  bold = false,
  color = navy,
) {
  const font = fonts[bold ? 1 : 0]
  const label = text.replace(/\s+/g, ' ').trim()
  const measured = pdfTextWidth(font, label, size)
  page.drawText(label, {
    x,
    y,
    font,
    size: Math.min(size, (width * size) / Math.max(1, measured)),
    color,
  })
}

export function drawStage(
  page: PDFPage,
  fonts: Fonts,
  map: MusicMap | null,
  catalog: StagePdfCatalog,
  box: { x: number; y: number; width: number; height: number },
  missing: string,
) {
  if (!map) {
    drawLabel(
      page,
      fonts,
      missing,
      box.x,
      box.y + box.height / 2,
      box.width,
      11,
      false,
      muted,
    )
    return
  }
  const view = catalog.stageView ?? defaultStageView
  map = {
    ...map,
    instruments: map.instruments.map((item) => ({
      ...item,
      position: stagePoint(item.position, map!.stage, view.front),
      rotation: (item.rotation + (view.front === 'bottom' ? 180 : 0)) % 360,
    })),
  }
  const scale = Math.min(
    box.width / map.stage.width,
    box.height / map.stage.depth,
  )
  const width = map.stage.width * scale,
    height = map.stage.depth * scale
  const x = box.x + (box.width - width) / 2,
    y = box.y + (box.height - height) / 2
  page.drawRectangle({
    x,
    y,
    width,
    height,
    color: soft,
    borderColor: rule,
    borderWidth: 1,
  })
  for (let i = 1; i < view.columns; i++) {
    const xx = x + (width * i) / view.columns
    page.drawLine({
      start: { x: xx, y },
      end: { x: xx, y: y + height },
      color: rule,
      thickness: 0.5,
    })
  }
  for (let i = 1; i < view.rows; i++) {
    const yy = y + (height * i) / view.rows
    page.drawLine({
      start: { x, y: yy },
      end: { x: x + width, y: yy },
      color: rule,
      thickness: 0.5,
    })
  }
  drawLabel(
    page,
    fonts,
    `Célula: ${(map.stage.width / view.columns).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} × ${(map.stage.depth / view.rows).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m`,
    x,
    y - 12,
    width,
    7,
    false,
    muted,
  )
  const compact = box.width < 300
  const r = Math.min(compact ? 7 : 12, width / 9, height / 12)
  const names = new Map(
    catalog.people.map((person) => [person.id, person.name]),
  )
  for (const item of map.instruments) {
    const cx = Math.max(
      x + r,
      Math.min(x + width - r, x + item.position.x * scale),
    )
    const cy = Math.max(
      y + r,
      Math.min(y + height - r, y + height - item.position.y * scale),
    )
    const image =
      item.customInstrumentId === undefined
        ? undefined
        : catalog.images.get(item.customInstrumentId)
    if (image) drawPdfInstrumentImage(page, image, cx, cy, r, item.rotation)
    else drawPdfInstrument(page, item, cx, cy, r)
  }
  for (const item of map.instruments) {
    const cx = x + item.position.x * scale
    if (map.kumis?.some((k) => k.instrumentIds.includes(item.id))) continue
    const cy = y + height - item.position.y * scale
    const players = item.playerIds
      .map((id) => names.get(id))
      .filter(Boolean)
      .join('/')
    const label =
      players ||
      customInstrumentFor(catalog, item)?.name ||
      getInstrumentType(item.kind).name
    const size = compact ? 8 : 10
    const span = Math.min(width, compact ? 120 : 220)
    const labelWidth = Math.min(span, pdfTextWidth(fonts[1], label, size))
    const left = Math.max(
      x,
      Math.min(x + width - labelWidth, cx - labelWidth / 2),
    )
    const baseline = Math.max(
      y + 12,
      Math.min(y + height - 17, cy - r - size - 2),
    )
    drawLabel(page, fonts, label, left, baseline, span, size, true)
  }
  for (const kumi of map.kumis ?? []) {
    const items = map.instruments.filter((item) =>
      kumi.instrumentIds.includes(item.id),
    )
    const cx =
      x +
      ((Math.min(...items.map((i) => i.position.x)) +
        Math.max(...items.map((i) => i.position.x))) /
        2) *
        scale
    const cy =
      y + height - Math.max(...items.map((i) => i.position.y)) * scale - r
    const labels = [kumi.playerIds.map((id) => names.get(id)).join('/')].filter(
      Boolean,
    )
    labels.forEach((label, index) => {
      const size = compact ? 8 : 10,
        span = Math.min(width, compact ? 120 : 220),
        labelWidth = Math.min(span, pdfTextWidth(fonts[1], label, size))
      drawLabel(
        page,
        fonts,
        label,
        Math.max(x, Math.min(x + width - labelWidth, cx - labelWidth / 2)),
        Math.max(y + 12, cy - (size + 2) * (index + 1)),
        span,
        size,
        true,
      )
    })
  }
  drawLabel(
    page,
    fonts,
    view.front === 'top' ? 'FRENTE DO PALCO' : 'FUNDO DO PALCO',
    x + 5,
    y + height - 10,
    width - 5,
    7,
    true,
    muted,
  )
  drawLabel(
    page,
    fonts,
    view.front === 'top' ? 'FUNDO DO PALCO' : 'FRENTE DO PALCO',
    x + 5,
    y + 3,
    width - 5,
    7,
    true,
    muted,
  )
}
