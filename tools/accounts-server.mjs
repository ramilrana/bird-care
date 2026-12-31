// The server for accounts on this laptop, for trying: node tools/accounts-server.mjs. Its database is in memory, and gone when it stops.
import { createServer } from 'node:http'
import server from '../server/accounts.js'
import { makeD1 } from '../server/d1-for-tests.ts'

const env = { DB: makeD1(), PEPPER: '0123456789abcdef'.repeat(4), PAGE: process.env.PAGE ?? 'http://localhost:5188' }
createServer(async (req, res) => {
  const parts = []
  for await (const p of req) parts.push(p)
  const request = new Request(`http://localhost:5192${req.url}`, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(parts) : undefined })
  Object.defineProperty(request, 'cf', { value: { country: process.env.COUNTRY ?? 'PH' } })
  const r = await server.fetch(request, env)
  res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()))
}).listen(5192, '127.0.0.1', () => console.log('Accounts for trying: http://localhost:5192'))
