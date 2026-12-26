import { PGlite } from '@electric-sql/pglite'
import type { Consulta } from '../servidor/index'
// @ts-expect-error És un .mjs sense tipus: el fa anar Node directament
import { migra } from '../scripts/migra.mjs'

export const PIN_MESTRE = 'mestre-de-prova'

/** Un Postgres de debò, en memòria, amb les mateixes migracions que a producció. */
export async function bdNova(pinMestre: string | undefined = PIN_MESTRE) {
  const bd = new PGlite()
  const fes = () =>
    migra({
      consulta: (text: string, valors?: unknown[]) => bd.query(text, valors),
      executa: (text: string) => bd.exec(text),
      pinMestre,
    })
  await fes()
  const consulta: Consulta = async (text, valors) =>
    (await bd.query<Record<string, unknown>>(text, valors)).rows
  return { bd, consulta, migraUnAltreCop: fes }
}
