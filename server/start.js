import Anthropic from '@anthropic-ai/sdk'
import { createApp } from './app.js'

const client = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ timeout: 30000, maxRetries: 1 })
  : null
const port = Number(process.env.PORT || 3000)
createApp(client).listen(
  port,
  process.env.RENDER ? '0.0.0.0' : '127.0.0.1',
  () => console.log('Margin listening on port', port),
)
