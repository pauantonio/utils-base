// Posa al dia les taules de la base. Tot o res: si una migració falla, no canvia res.
//   node compartit/base/scripts/migra.mjs [--nomes-produccio]
// Va abans de les migracions de l'eina, que hi poden fer referència.
import { readdir, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { xifra } from '../servidor/secrets.ts'

const carpeta = new URL('../migracions/', import.meta.url)

/**
 * `consulta` porta valors i torna { rows }; `executa` fa un fitxer sencer.
 * Són a part perquè les proves fan servir un Postgres en memòria, que les separa.
 */
export async function migra({ consulta, executa, pinMestre, avisa = () => {} }) {
  await consulta('BEGIN')
  try {
    await consulta('SELECT pg_advisory_xact_lock(20261227)')
    await consulta('CREATE TABLE IF NOT EXISTS public.migracions_base (nom text PRIMARY KEY)')
    const { rows } = await consulta('SELECT nom FROM public.migracions_base')
    const fetes = new Set(rows.map((fila) => fila.nom))
    const fitxers = (await readdir(carpeta)).filter((nom) => nom.endsWith('.sql')).sort()
    for (const nom of fitxers.filter((fitxer) => !fetes.has(fitxer))) {
      await executa(await readFile(new URL(nom, carpeta), 'utf8'))
      await consulta('INSERT INTO public.migracions_base VALUES ($1)', [nom])
      avisa(`base: ${nom}`)
    }

    const { rows: mestres } = await consulta('SELECT 1 FROM base.mestre')
    if (!mestres.length && pinMestre) {
      await consulta('INSERT INTO base.mestre (pin_xifrat) VALUES ($1)', [await xifra(pinMestre)])
      avisa('base: PIN_MESTRE ja és el PIN mestre.')
    } else if (!mestres.length) {
      avisa('base: encara no hi ha PIN mestre. Posa PIN_MESTRE a Vercel i torna a desplegar.')
    }
    await consulta('COMMIT')
  } catch (error) {
    await consulta('ROLLBACK').catch(() => {})
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--nomes-produccio') && process.env.VERCEL_ENV !== 'production') {
    console.log('base: les migracions només es fan a producció.')
    process.exit(0)
  }
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL.')
  const { default: pg } = await import('pg')
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await migra({
      consulta: (text, valors) => client.query(text, valors),
      executa: (text) => client.query(text),
      pinMestre: process.env.PIN_MESTRE,
      avisa: console.log,
    })
    console.log('base: al dia.')
  } finally {
    await client.end()
  }
}
