// Lets the dev server fly missions: a request from the page goes to record.py and back.
// It only runs on your own machine. A built page on a plain web host has no simulator.

import { spawn } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import type { Connect, Plugin } from 'vite'

const SCRIPT = fileURLToPath(new URL('record.py', import.meta.url))
const SOURCE = fileURLToPath(new URL('../../src', import.meta.url))
const BIGGEST_REQUEST = 100_000 // bytes
const LONGEST_FLIGHT = 30_000 // milliseconds

export function simulator(): Plugin {
  const add = ({ middlewares }: { middlewares: Connect.Server }) => {
    middlewares.use('/api/simulator', answer)
  }
  return { name: 'murphy-simulator', configureServer: add, configurePreviewServer: add }
}

function answer(request: IncomingMessage, response: ServerResponse) {
  const send = (status: number, body: string) => {
    if (response.headersSent) return
    response.writeHead(status, { 'content-type': 'application/json' }).end(body)
  }
  // Another website can't send JSON here without asking the browser first, and we never say yes.
  if (request.method !== 'POST' || !request.headers['content-type']?.startsWith('application/json')) {
    return send(405, '{"error":"Send a POST request with JSON."}')
  }

  let body = ''
  request.on('data', (chunk: Buffer) => {
    body += chunk
    if (body.length > BIGGEST_REQUEST) {
      send(413, '{"error":"That mission plan is too big."}')
      request.destroy()
    }
  })
  request.on('end', () => {
    const python = spawn('python3', [SCRIPT], {
      env: { ...process.env, PYTHONPATH: SOURCE },
      timeout: LONGEST_FLIGHT,
    })
    let output = ''
    let errors = ''
    python.stdout.on('data', (chunk: Buffer) => (output += chunk))
    python.stderr.on('data', (chunk: Buffer) => (errors += chunk))
    python.on('error', () => send(500, '{"error":"Could not start python3. Is it installed?"}'))
    python.on('close', (code) => {
      if (code === 0) return send(200, output)
      console.error(errors)
      const reason = errors.trim().split('\n').at(-1) || 'The simulator stopped early.'
      send(500, JSON.stringify({ error: reason }))
    })
    python.stdin.on('error', () => {}) // python quit before reading; 'close' reports why
    python.stdin.end(body)
  })
}
