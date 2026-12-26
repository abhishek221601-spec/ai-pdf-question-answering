import express from 'express'
import helmet from 'helmet'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { fork } from 'node:child_process'
import { rateLimit } from 'express-rate-limit'
import { answer, search } from './search.js'

function extract(buffer) {
  return new Promise((resolve) => {
    const worker = fork(new URL('./pdf-worker.js', import.meta.url), [], {
      serialization: 'advanced',
      execArgv: ['--max-old-space-size=192'],
      env: { ...process.env, ANTHROPIC_API_KEY: '' },
    })
    const failure = { error: 'Unable to process this PDF.' }
    const timeout = setTimeout(() => {
      resolve({ error: 'Processing timed out. Try a smaller PDF.' })
      worker.kill()
    }, 20000)
    worker.once('message', (result) => {
      clearTimeout(timeout)
      resolve(result)
    })
    worker.once('error', () => resolve(failure))
    worker.once('exit', () => {
      clearTimeout(timeout)
      resolve(failure)
    })
    worker.send(buffer, (error) => {
      if (error) resolve(failure)
    })
  })
}

export function createApp(client = null) {
  const app = express()
  const docs = new Map()
  const lifetime = 30 * 60 * 1000
  let parsing = 0
  function prune() {
    for (const [id, d] of docs) if (d.expires <= Date.now()) docs.delete(id)
  }
  setInterval(prune, 60000).unref()
  if (process.env.RENDER) app.set('trust proxy', 1)
  app.use(helmet(), express.json({ limit: '12kb' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/health', (req, res) =>
    res.json({ mode: client ? 'claude' : 'search' }),
  )
  const limit = (n) =>
    rateLimit({
      windowMs: 60000,
      limit: n,
      message: { error: 'Too many requests. Try again in a minute.' },
    })
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 1, parts: 3 },
  })
  app.post(
    '/api/documents',
    limit(6),
    upload.single('pdf'),
    async (req, res) => {
      if (req.file?.buffer.subarray(0, 5).toString() !== '%PDF-')
        return res.status(400).json({ error: 'Choose a PDF file.' })
      prune()
      if (parsing >= 2 || docs.size + parsing >= 16)
        return res
          .status(503)
          .json({ error: 'Document storage is busy. Try again later.' })
      parsing++
      try {
        const result = await extract(req.file.buffer)
        if (result.error || !result.chunks.length)
          return res
            .status(422)
            .json({
              error: result.error || 'No selectable text found. Run OCR first.',
            })
        const id = randomUUID()
        docs.set(id, { chunks: result.chunks, expires: Date.now() + lifetime })
        res.status(201).json({ id, pages: result.pages })
      } finally {
        parsing--
      }
    },
  )
  app.post('/api/questions', limit(15), async (req, res) => {
    const { id, question } = req.body || {}
    prune()
    const doc = docs.get(id)
    if (!doc)
      return res
        .status(404)
        .json({ error: 'Document unavailable or expired. Upload it again.' })
    if (
      typeof question !== 'string' ||
      !question.trim() ||
      question.length > 600
    )
      return res
        .status(400)
        .json({ error: 'Enter a question of up to 600 characters.' })
    try {
      res.json(await answer(client, question, search(doc.chunks, question)))
    } catch {
      res
        .status(502)
        .json({
          error:
            'Claude is unavailable. Check the server configuration or try later.',
        })
    }
  })
  app.delete('/api/documents', limit(30), (req, res) => {
    docs.delete(req.body?.id)
    res.sendStatus(204)
  })
  app.use(express.static('dist'))
  app.use((err, req, res, next) => {
    const big = err.code === 'LIMIT_FILE_SIZE' || err.status === 413
    res
      .status(big ? 413 : 400)
      .json({
        error: big ? 'Upload a PDF of 8 MB or less.' : 'Invalid request.',
      })
  })
  return app
}
