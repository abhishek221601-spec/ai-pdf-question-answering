import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { writeFile } from 'node:fs/promises'
const pdf = await PDFDocument.create()
const serif = await pdf.embedFont(StandardFonts.TimesRoman)
const pages = [
  [
    'The depletion region',
    'When p-type and n-type materials meet, mobile carriers diffuse across the junction. This leaves fixed ions near the interface. The electric field in this depletion region opposes further diffusion.',
  ],
  [
    'Forward bias',
    'A forward bias lowers the junction barrier. In an ideal diode, the energy separation of the electron and hole quasi-Fermi levels is q times the junction voltage. At 2 volts the separation is 2 eV, approximately 3.2 x 10^-19 joules.',
  ],
  [
    'Reverse bias',
    'Reverse bias widens the depletion region. A small leakage current flows until the applied reverse voltage reaches the breakdown region. A series resistor can limit the current.',
  ],
]
for (const [i, [title, body]] of pages.entries()) {
  const p = pdf.addPage([550, 650])
  const color = rgb(0.08, 0.33, 0.25)
  p.drawText(
    'MARGIN    /    ELECTRONICS                                    0' + (i + 1),
    { x: 42, y: 601, size: 12, color },
  )
  p.drawText(title, { x: 42, y: 498, size: 36, color, font: serif })
  p.drawText(body, {
    x: 42,
    y: 440,
    maxWidth: 460,
    lineHeight: 26,
    size: 17,
    font: serif,
  })
}
await writeFile('public/sample.pdf', await pdf.save())
