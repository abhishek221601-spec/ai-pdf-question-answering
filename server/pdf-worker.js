import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { indexPage } from './search.js'

function reply(result) {
  process.send(result, () => process.disconnect())
}

const workerData = await new Promise((resolve) => process.once('message', resolve))
try {
  const pdf = await getDocument({
    data: new Uint8Array(workerData),
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: 0,
  }).promise
  if (pdf.numPages > 100) throw Error('limit')
  let size = 0
  const chunks = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const { items } = await page.getTextContent()
    const text = items
      .map((item) => item.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    size += text.length
    if (size > 500000) throw Error('limit')
    chunks.push(...indexPage(text, n))
    page.cleanup()
  }
  reply({ pages: pdf.numPages, chunks })
} catch (e) {
  reply({
    error:
      e.message === 'limit'
        ? 'PDF exceeds 100 pages or 500,000 characters.'
        : 'Choose a valid, unlocked PDF.',
  })
}
