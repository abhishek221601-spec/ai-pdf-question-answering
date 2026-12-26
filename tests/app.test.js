import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createApp } from '../server/app.js'
import { answer, indexPage } from '../server/search.js'
const pdf = await readFile('public/sample.pdf')
const question = 'How far apart are the quasi-Fermi levels at 2 volts?'

async function service(t, client) {
  const server = createApp(client).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  return {
    async upload(file = pdf) {
      const body = new FormData()
      body.append(
        'pdf',
        new Blob([file], { type: 'application/pdf' }),
        'notes.pdf',
      )
      return fetch(base + '/api/documents', { method: 'POST', body })
    },
    async ask(id, q = question, remove = false) {
      return fetch(base + (remove ? '/api/documents' : '/api/questions'), {
        method: remove ? 'DELETE' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, question: q }),
      })
    },
    base,
  }
}
test('upload, retrieve the correct page, handle no match, then forget the document', async (t) => {
  const api = await service(t)
  assert.equal((await fetch(api.base)).status, 200)
  const res = await api.upload()
  assert.equal(res.status, 201)
  const { id, pages } = await res.json()
  assert.equal(pages, 3)
  for (const [q, page] of [
    [question, 2],
    ['fixed ions', 1],
    ['leakage current', 3],
  ]) {
    const result = await (await api.ask(id, q)).json()
    assert.equal(result.mode, 'search')
    assert.equal(result.sources[0].page, page)
    assert.ok(result.answer.endsWith('[' + page + ']'))
  }
  assert.equal((await (await api.ask(id, 'volcano')).json()).mode, 'empty')
  assert.equal((await api.ask(id, '')).status, 400)
  assert.equal((await api.ask(id, '', true)).status, 204)
  assert.equal((await api.ask(id)).status, 404)
})
test('reject non-PDF, corrupt and oversized inputs', async (t) => {
  const api = await service(t)
  assert.equal((await api.upload('hello')).status, 400)
  assert.equal((await api.upload('%PDF-123')).status, 422)
  assert.equal((await api.upload(new Uint8Array(8388609))).status, 413)
})
test('mock Claude receives page context and returns a cited answer', async (t) => {
  const api = await service(t, {
    messages: {
      create: async (payload) => {
        const { passages } = JSON.parse(payload.messages[0].content)
        assert.equal(passages[0].page, 2)
        return {
          content: [{ type: 'text', text: 'The separation is 2 eV [2].' }],
        }
      },
    },
  })
  const { id } = await (await api.upload()).json()
  assert.equal((await (await api.ask(id)).json()).mode, 'claude')
})
test('do not display fabricated page numbers', async () => {
  const fake = {
    messages: {
      create: async () => ({ content: [{ type: 'text', text: 'Wrong [77]' }] }),
    },
  }
  assert.equal(
    (await answer(fake, question, [{ page: 2, text: '2 eV' }])).mode,
    'empty',
  )
})
test('consecutive chunks share a complete sentence', () => {
  const items = indexPage(
    'An example from the lecture. '.repeat(35) +
      'A boundary sentence. ' +
      'Next topic. '.repeat(20),
    3,
  )
  assert.ok(items.length > 1)
  assert.ok(items[0].text.endsWith(items[1].text.split('.')[0] + '.'))
})
