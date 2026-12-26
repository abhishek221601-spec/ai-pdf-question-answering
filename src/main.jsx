import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  ArrowUpRight,
  ArrowUp,
  FileText,
  Upload,
  Trash2,
  LoaderCircle,
  ArrowRight,
  Quote,
} from 'lucide-react'
import './style.css'

async function api(path, options) {
  const res = await fetch('/api/' + path, options)
  if (res.status === 204) return
  const data = await res.json()
  if (!res.ok) throw Error(data.error || 'Request failed.')
  return data
}
const json = (body, method = 'POST') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
function App() {
  const [mode, setMode] = useState('connecting'),
    [doc, setDoc] = useState(null)
  const [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [drag, setDrag] = useState(false)
  const [q, setQ] = useState(''),
    [history, setHistory] = useState([])
  const picker = useRef()
  useEffect(() => {
    api('health')
      .then((r) => setMode(r.mode))
      .catch(() => setMode('offline'))
  }, [])
  useEffect(
    () => () => {
      if (doc) URL.revokeObjectURL(doc.url)
    },
    [doc],
  )
  async function load(file, sample = false) {
    if (busy) return
    setBusy('Reading pages')
    setError('')
    try {
      if (sample)
        file = new File(
          [await (await fetch('/sample.pdf')).blob()],
          'Diode study notes.pdf',
          { type: 'application/pdf' },
        )
      if (!file || !file.name.toLowerCase().endsWith('.pdf'))
        throw Error('Choose a PDF file.')
      if (file.size > 8388608)
        throw Error('File too large. Choose a PDF up to 8 MB.')
      const form = new FormData()
      form.append('pdf', file)
      const data = await api('documents', { method: 'POST', body: form })
      setDoc({
        ...data,
        name: file.name,
        url: URL.createObjectURL(file),
        sample,
      })
      if (sample) setQ('How far apart are the quasi-Fermi levels at 2 volts?')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }
  async function ask(e) {
    e.preventDefault()
    if (!q.trim() || busy) return
    setBusy('Finding passages')
    setError('')
    try {
      const result = await api(
        'questions',
        json({ id: doc.id, question: q.trim() }),
      )
      setHistory([{ ...result, q }, ...history])
      setQ('')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }
  async function clear() {
    setBusy('Removing')
    try {
      await api('documents', json({ id: doc.id }, 'DELETE'))
      setDoc(null)
      setHistory([])
      setQ('')
      setError('')
    } catch {
      setError('Removal failed. Retry or wait for expiry.')
    } finally {
      setBusy('')
    }
  }
  return (
    <>
      <header>
        <div className="logo">
          <BookOpen />
          Margin
        </div>
        <small>
          {
            {
              claude: 'Claude answers',
              search: 'Passage search',
              connecting: 'Connecting',
              offline: 'Offline',
            }[mode]
          }
        </small>
      </header>
      <main>
        {!doc ? (
          <section className="intro">
            <div className="copy">
              <div className="label">PDF STUDY DESK</div>
              <h1>
                Ask your notes.
                <br />
                <em>Find the page.</em>
              </h1>
              <p>
                Upload a chapter or a set of lecture notes. Ask a question and
                open the exact page behind each result.
              </p>
              <button
                className="sample"
                disabled={!!busy}
                onClick={() => load(null, true)}
              >
                <BookOpen size={18} />
                Try sample notes on diodes <ArrowUpRight size={17} />
              </button>
            </div>
            <div
              className={'upload ' + (drag ? 'drag' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                load(e.dataTransfer.files[0])
              }}
            >
              <div className="paper">
                <FileText size={38} strokeWidth={1.4} />
              </div>
              <h2>Drop a PDF here</h2>
              <p>Selectable text · 8 MB · 100 pages max</p>
              <input
                hidden
                ref={picker}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  if (e.target.files[0]) load(e.target.files[0])
                  e.target.value = ''
                }}
              />
              <button
                className="primary"
                disabled={!!busy}
                onClick={() => picker.current.click()}
              >
                {busy ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <Upload size={18} />
                )}
                {busy || 'Choose PDF'}
              </button>
            </div>
          </section>
        ) : (
          <section className="desk">
            <div className="file">
              <FileText />
              <div>
                <b>{doc.name}</b>
                <p>
                  {doc.pages} pages ·{' '}
                  <a target="_blank" rel="noreferrer" href={doc.url}>
                    Open PDF
                  </a>
                </p>
              </div>
              <button
                disabled={!!busy}
                onClick={clear}
                aria-label="Remove document"
              >
                <Trash2 size={18} />
              </button>
            </div>
            <h2>What would you like to know?</h2>
            <form onSubmit={ask}>
              <input
                aria-label="Question"
                maxLength={600}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Ask about a concept from this PDF…"
                disabled={!!busy}
              />
              <button
                className="primary"
                disabled={!!busy || !q.trim()}
                aria-label="Ask"
              >
                {busy ? <LoaderCircle className="spin" /> : <ArrowUp />}
              </button>
            </form>
            <div aria-live="polite">
              {busy && <p>{busy}…</p>}
              {history.map((item, i) => (
                <article key={history.length - i}>
                  <h3>{item.q}</h3>
                  <div className="label">
                    <Quote size={15} />
                    {item.mode === 'search'
                      ? 'MATCHING EXCERPT'
                      : item.mode === 'claude'
                        ? 'CLAUDE ANSWER'
                        : 'SEARCH RESULT'}
                  </div>
                  <p className="answer">{item.answer}</p>
                  <div className="pages">
                    {[...new Set(item.sources.map((s) => s.page))].map((p) => (
                      <a
                        key={p}
                        href={doc.url + '#page=' + p}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Page {p}
                        <ArrowRight size={14} />
                      </a>
                    ))}
                  </div>
                  {!!item.sources.length && (
                    <details>
                      <summary>Review retrieved passages</summary>
                      {item.sources.map((s, j) => (
                        <p key={j}>
                          <b>p. {s.page}</b> {s.text}
                        </p>
                      ))}
                    </details>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          Extracted text stays in server memory for up to 30 minutes.{' '}
          {mode === 'search'
            ? 'Search returns excerpts without sending text to Claude.'
            : 'In Claude mode, questions and matching passages go to Anthropic.'}{' '}
          Use non-sensitive PDFs.
        </footer>
      </main>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
