// Un Postgres en memòria: cada cop que s'engega, comença de zero.
// En una eina de debò, això és `bd/connexio.ts`, amb Neon.
import { PGlite } from '@electric-sql/pglite'
import type { Consulta } from '../servidor/index.js'
// @ts-expect-error És un .mjs sense tipus: el fa anar Node directament
import { migra } from '../scripts/migra.mjs'

const pg = new PGlite()
await migra({
  consulta: (text: string, valors?: unknown[]) => pg.query(text, valors),
  executa: (text: string) => pg.exec(text),
  pinMestre: 'mestre-de-prova',
})
// Les taules de l'eina es lliguen a la instància, i s'esborren amb ella
await pg.exec(`CREATE TABLE cartells (
  instancia_id integer PRIMARY KEY REFERENCES base.instancies ON DELETE CASCADE,
  text text NOT NULL,
  obert boolean NOT NULL DEFAULT true
)`)

export const consulta: Consulta = async (text, valors) =>
  (await pg.query<Record<string, unknown>>(text, valors)).rows
