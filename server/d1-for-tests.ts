import { readFileSync } from 'node:fs'

/** The parts of Cloudflare's D1 that the server uses, on Node's own SQLite. */
export function makeD1() {
  const { DatabaseSync } = (process as unknown as { getBuiltinModule(name: string): any }).getBuiltinModule('node:sqlite')
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('server/schema.sql', 'utf8'))
  const statement = (sql: string, values: unknown[] = []) => {
    const run = () => {
      const s = db.prepare(sql)
      const results = s.columns().length ? s.all(...values) : (s.run(...values), [])
      return { results: results.map((r: object) => ({ ...r })), meta: { changes: db.prepare('SELECT changes() AS n').get().n } }
    }
    return {
      bind: (...v: unknown[]) => statement(sql, v),
      first: async () => run().results[0] ?? null,
      all: async () => run(),
      run: async () => run(),
      now: run,
    }
  }
  return {
    prepare: (sql: string) => statement(sql),
    /** All or nothing, as on D1. */
    async batch(list: { now(): unknown }[]) {
      db.exec('BEGIN')
      try {
        const out = list.map((s) => s.now())
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    rows: (table: string): Record<string, unknown>[] => db.prepare(`SELECT * FROM ${table}`).all().map((r: object) => ({ ...r })),
  }
}
