# Margin · AI PDF Question-Answering App

Upload a text-based PDF, ask a study question and open the cited pages in the original document. The sample is a three-page electronics handout. Ask **“How far apart are the quasi-Fermi levels at 2 volts?”** and check page 2 for the 2 eV result.

[Sample PDF](public/sample.pdf) · [Retrieval logic](server/search.js) · [API tests](tests/app.test.js) · [Render configuration](render.yaml)

## Run locally

Use Node.js 24 and npm. Run these commands from the repository root.

~~~sh
npm ci
npm run build
npm test
npm start
~~~

Open [localhost:3000](http://localhost:3000) and choose **Try sample notes on diodes**. Rebuild after changing the React frontend.

| Mode | What happens |
|---|---|
| Passage search | Without a key, the app returns the highest-ranked excerpt with its page number. No model call is made. |
| Claude answers | When the server has an Anthropic key, it sends the question and up to five passages to Claude. It checks the page numbers against the supplied passages before displaying an answer. |

For Claude mode, copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY` there. Restart the server. Keep the key on the server and out of Git. Model requests can incur charges. The model is configurable with `CLAUDE_MODEL`.

## How retrieval works

1. Express and Multer accept one PDF of up to 8 MB. A worker parses selectable text with PDF.js. The limits are 100 pages and 500,000 extracted characters. Scans need OCR first.
2. Each passage belongs to one physical PDF page. The index groups sentences into roughly 1,050-character passages and repeats the previous sentence where it fits. Sentences over 850 characters are split. This trades some repetition for context at chunk boundaries.
3. The server builds a term index once per upload. Question terms that appear in fewer passages receive more weight. Results include the original excerpts and links to their PDF pages. Printed page labels can differ.
4. React keeps the current session’s questions in memory. Uploading the same file again is unnecessary until the session expires.

Matching page numbers do not guarantee a correct answer. Check the excerpts. Keyword retrieval can miss synonyms or questions that require context across pages.

## REST endpoints

| Method and path | Input | Result |
|---|---|---|
| GET /api/health | None | Current answer mode |
| POST /api/documents | Multipart field `pdf` | Document ID and page count |
| POST /api/questions | JSON with `id` and `question` | Answer mode, answer text and source passages |
| DELETE /api/documents | JSON with `id` | Removes the index, returns 204 |

## Deployment and data handling

Use [Render Blueprints](https://render.com/docs/infrastructure-as-code) with this repository’s `render.yaml`. The default configuration starts a single service in search mode. Check `/api/health` after deployment. Only enable a paid model on a public service after adding access controls and spending limits. The sample includes rate limits but no user accounts.

The server retains the extracted index in memory for 30 minutes, with periodic cleanup. A restart clears all documents. A document ID grants access to that document. Use non-sensitive material. Raw files are processed in memory. The browser uses a local object URL to display the original PDF.

For local debugging with synthetic notes, set `LOG_PASSAGES=true` in Claude mode to inspect the exact passages sent to the model. Leave this off on shared servers because logs may outlive the session.

## Verification

The test suite uploads a generated PDF, checks retrieval on all three pages, deletes the index, exercises invalid and oversized uploads, checks sentence overlap and tests citation handling with a mock model. Tests need no API credits. Regenerate the sample with `node tests/sample.js`.

This AI-assisted portfolio project includes a synthetic test set. It has no measured classroom accuracy or latency claims.
