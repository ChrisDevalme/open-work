import { waitUntil } from '@vercel/functions'
import { createApp } from '../backend/app.js'

const app = createApp({ deferWork: waitUntil })

export const config = { api: { bodyParser: false } }

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  // Vercel can pass the rewritten URL to the function. Reconstruct the API path in that case.
  if (url.pathname === '/api/open-work' || url.pathname === '/api/open-work.js') {
    const path = url.searchParams.get('openWorkPath') ?? ''
    if (!/^[a-zA-Z0-9/_-]*$/.test(path)) {
      res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify({ error: 'Endpoint not found.' }))
    }
    url.pathname = '/api/' + path
  }
  url.searchParams.delete('openWorkPath')
  req.url = url.pathname + url.search
  return app(req, res)
}
