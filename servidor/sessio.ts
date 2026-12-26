import { potFer, type Definicio, type Rol } from '../comu/definicio.js'
import { coincideix, empremta, tokenNou } from './secrets.js'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Fila = Record<string, any>
/** Fa una consulta amb $1, $2… i en torna les files */
export type Consulta = (text: string, valors?: unknown[]) => Promise<Fila[]>

export interface Instancia {
  id: number
  adreca: string
  nom: string
  arxivada: boolean
}
export interface InstanciaPrivada extends Instancia {
  pin_xifrat: string | null
}

export interface Persona {
  id: number
  nom: string
  usuari: string
  mestre: boolean
}

export interface Acces {
  instancia: Instancia
  rol: Rol | 'mestre'
  /** Com surt al registre: el nom de la persona, «PIN del casal» o «PIN mestre» */
  qui: string
  persona: Persona | null
}

/** Una resposta que s'ha d'ensenyar tal com és a qui ha fet la petició. */
export class Problema extends Error {
  estat: number
  constructor(estat: number, missatge: string) {
    super(missatge)
    this.estat = estat
  }
}

const MAX_INTENTS = 10
const DIES = 30

export async function buscaInstancia(
  consulta: Consulta,
  adreca: string,
): Promise<InstanciaPrivada | null> {
  const [fila] = await consulta(
    `SELECT id, adreca, nom, pin_xifrat, arxivada IS NOT NULL AS arxivada FROM base.instancies
     WHERE adreca = $1 OR id = (SELECT instancia_id FROM base.adreces_antigues WHERE adreca = $1)
     ORDER BY adreca = $1 DESC LIMIT 1`,
    [adreca],
  )
  return (fila as InstanciaPrivada | undefined) ?? null
}

/*
 * Galetes. N'hi ha una per al compte o el PIN mestre i una per a cada PIN d'instància: qui porta
 * dos casals amb PIN no ha de tornar a entrar cada cop que canvia. El codi de la pàgina no les pot llegir.
 */
const PRINCIPAL = 'utils_sessio'
const PER_PIN = 'utils_pin_'

const esSegura = (request: Request) =>
  request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https:')
const nomComplet = (request: Request, nom: string) => (esSegura(request) ? '__Host-' : '') + nom

function llegeixGaletes(request: Request) {
  const prefix = nomComplet(request, '')
  const galetes = new Map<string, string>()
  for (const tros of (request.headers.get('cookie') ?? '').split(/; */)) {
    const igual = tros.indexOf('=')
    const nom = tros.slice(0, igual)
    if (igual > 0 && nom.startsWith(prefix)) {
      const net = nom.slice(prefix.length)
      if (net === PRINCIPAL || net.startsWith(PER_PIN)) galetes.set(net, tros.slice(igual + 1))
    }
  }
  return galetes
}

const galeta = (request: Request, nom: string, valor: string, segons: number) =>
  `${nomComplet(request, nom)}=${valor}; Path=/; Max-Age=${segons}; HttpOnly; SameSite=Lax${esSegura(request) ? '; Secure' : ''}`

/**
 * Els altres subdominis d'utils.cat són «el mateix lloc» per al navegador, i les galetes hi
 * viatjarien. Per això, per canviar res, la petició ha de sortir de la mateixa adreça.
 */
export function comprovaOrigen(request: Request) {
  if (request.method === 'GET' || request.method === 'HEAD') return
  const amfitrio = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const origen = request.headers.get('origin')
  if (!origen || !URL.canParse(origen) || new URL(origen).host !== amfitrio)
    throw new Problema(403, "La petició no ve d'aquesta web.")
}

export function creaSessions(consulta: Consulta, definicio: Definicio, delPin: string) {
  const deTokens = (request: Request, instancia: Instancia | null) => {
    const galetes = llegeixGaletes(request)
    return [galetes.get(PRINCIPAL), instancia && galetes.get(PER_PIN + instancia.id)]
      .filter((token) => typeof token === 'string')
      .map(empremta)
  }

  /** Obre una sessió i en torna la galeta. La que hi havia al mateix lloc es tanca. */
  async function obre(
    request: Request,
    de: { persona?: number; instancia?: number },
  ): Promise<string> {
    const nom = de.instancia ? PER_PIN + de.instancia : PRINCIPAL
    const anterior = llegeixGaletes(request).get(nom)
    const token = tokenNou()
    await consulta(
      `WITH fora AS (DELETE FROM base.sessions WHERE caduca < now() OR token_xifrat = $4)
       INSERT INTO base.sessions (token_xifrat, persona_id, instancia_id) VALUES ($1, $2, $3)`,
      [
        empremta(token),
        de.persona ?? null,
        de.instancia ?? null,
        anterior ? empremta(anterior) : null,
      ],
    )
    return galeta(request, nom, token, DIES * 86400)
  }

  /** Tanca totes les sessions que aquest navegador hi tingui obertes. */
  async function tanca(request: Request): Promise<string[]> {
    const galetes = llegeixGaletes(request)
    await consulta('DELETE FROM base.sessions WHERE token_xifrat = ANY($1::text[])', [
      [...galetes.values()].map(empremta),
    ])
    return [...galetes.keys()].map((nom) => galeta(request, nom, '', 0))
  }

  /** Cada visita allarga la sessió un mes. Torna les galetes amb la data nova. */
  async function allarga(request: Request): Promise<string[]> {
    const galetes = [...llegeixGaletes(request)]
    if (!galetes.length) return []
    const vives = await consulta(
      `UPDATE base.sessions SET caduca = now() + interval '${DIES} days'
       WHERE token_xifrat = ANY($1::text[]) AND caduca > now() RETURNING token_xifrat`,
      [galetes.map(([, token]) => empremta(token))],
    )
    const si = new Set(vives.map((fila) => fila.token_xifrat))
    return galetes.map(([nom, token]) =>
      si.has(empremta(token))
        ? galeta(request, nom, token, DIES * 86400)
        : galeta(request, nom, '', 0),
    )
  }

  /**
   * Qui fa la petició. `rol` és el que té en aquella instància, o `mestre`; buit si no hi té accés.
   * Torna null si no ha entrat. Es mira cada cop: treure un accés té efecte a l'instant.
   */
  async function qui(request: Request, instancia: Instancia | null) {
    const tokens = deTokens(request, instancia)
    if (!tokens.length) return null
    const files = await consulta(
      `SELECT s.persona_id, s.instancia_id, p.nom, p.usuari, p.mestre, a.rol
       FROM base.sessions s
       LEFT JOIN base.persones p ON p.id = s.persona_id
       LEFT JOIN base.accessos a ON a.persona_id = p.id AND a.instancia_id = $2
       WHERE s.token_xifrat = ANY($1::text[]) AND s.caduca > now()`,
      [tokens, instancia?.id ?? null],
    )
    const opcions = files.map((fila) => {
      const persona: Persona | null = fila.persona_id && {
        id: fila.persona_id,
        nom: fila.nom,
        usuari: fila.usuari,
        mestre: fila.mestre,
      }
      const mestre = persona ? persona.mestre : fila.instancia_id === null
      let rol: Rol | 'mestre' | null = mestre ? 'mestre' : null
      // Si l'eina deixa de tenir moderació, qui en feia no hi entra.
      if (!mestre && instancia && !instancia.arxivada) {
        if (!persona) rol = fila.instancia_id === instancia.id ? 'administracio' : null
        else if (fila.rol !== 'moderacio' || definicio.moderacio) rol = fila.rol ?? null
      }
      return { persona, rol, qui: persona?.nom ?? (mestre ? 'PIN mestre' : delPin) }
    })
    // Amb un compte i un PIN alhora, mana el que pot fer més; si empaten, el compte, que té nom.
    return (
      opcions.sort((a, b) =>
        a.rol === b.rol
          ? Number(!!b.persona) - Number(!!a.persona)
          : potFer(a.rol, b.rol ?? 'moderacio')
            ? -1
            : 1,
      )[0] ?? null
    )
  }

  /**
   * Compta l'intent abans de comprovar-lo, perquè molts alhora no s'escapin. Els dolents continuen
   * comptant encara que després s'encerti: si no, amb un PIN bo es podria provar el mestre sense límit.
   */
  async function ambLimit<T>(clau: string, prova: () => Promise<T | null>): Promise<T | null> {
    const [intent] = await consulta('INSERT INTO base.intents (clau) VALUES ($1) RETURNING id', [
      clau,
    ])
    const [{ fets }] = await consulta(
      `SELECT count(*)::int AS fets FROM base.intents
       WHERE clau = $1 AND quan > now() - interval '15 minutes'`,
      [clau],
    )
    if (fets > MAX_INTENTS)
      throw new Problema(429, "Massa intents. Torna-ho a provar d'aquí a un quart d'hora.")
    const resultat = await prova()
    if (resultat !== null)
      await consulta(`DELETE FROM base.intents WHERE id = $1 OR quan < now() - interval '1 day'`, [
        intent.id,
      ])
    return resultat
  }

  /** El PIN mestre obre totes les instàncies; el d'una instància, només la seva. */
  async function entraAmbPin(request: Request, instancia: InstanciaPrivada | null, pin: string) {
    return ambLimit(instancia ? `instancia:${instancia.id}` : 'mestre', async () => {
      const [mestre] = await consulta('SELECT pin_xifrat FROM base.mestre')
      if (!instancia && !mestre)
        throw new Problema(
          409,
          'Encara no hi ha PIN mestre. Posa PIN_MESTRE a Vercel i torna a desplegar.',
        )
      if (await coincideix(pin, mestre?.pin_xifrat)) return obre(request, {})
      if (!instancia || instancia.arxivada) return null
      if (!(await coincideix(pin, instancia.pin_xifrat))) return null
      return obre(request, { instancia: instancia.id })
    })
  }

  async function entraAmbCompte(request: Request, usuari: string, contrasenya: string) {
    return ambLimit(`compte:${usuari}`, async () => {
      const [persona] = await consulta(
        'SELECT id, contrasenya_xifrada FROM base.persones WHERE usuari = $1',
        [usuari],
      )
      if (!(await coincideix(contrasenya, persona?.contrasenya_xifrada))) return null
      return obre(request, { persona: persona.id })
    })
  }

  return { obre, tanca, allarga, qui, ambLimit, entraAmbPin, entraAmbCompte, deTokens }
}
