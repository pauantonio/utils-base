import {
  MAX_NOM,
  MIN_CONTRASENYA,
  MIN_PIN_MESTRE,
  NOM_ROL,
  RESERVADES,
  majuscula,
  paraules,
  potFer,
  rolsDe,
  type Definicio,
  type Rol,
} from '../comu/definicio.js'
import { coincideix, empremta, pinNou, tokenNou, xifra } from './secrets.js'
import {
  Problema,
  buscaInstancia,
  comprovaOrigen,
  creaSessions,
  type Acces,
  type Consulta,
  type Fila,
  type Instancia,
  type InstanciaPrivada,
  type Persona,
} from './sessio.js'

export { Problema, type Acces, type Consulta, type Instancia, type Persona }

interface Opcions {
  definicio: Definicio
  /**
   * Fa una consulta amb $1, $2… És l'única cosa que la base sap de la connexió. Pot tornar les
   * files, com el client de Neon, o un objecte que les porta a `rows`, com pg.
   */
  consulta: (text: string, valors?: unknown[]) => PromiseLike<unknown>
  /** Què porta una instància nova. Si falla, la instància no es crea. */
  enCrear?: (instancia: Instancia) => Promise<unknown>
}

interface Peticio {
  request: Request
  cos: Fila
  /** La que diu la petició. Només hi és segur si l'acció demana un rol. */
  instancia: InstanciaPrivada | null
  /** Qui la fa. Sense rol: hi ha entrat, però en aquesta instància no hi pot fer res. */
  acces: { rol: Acces['rol'] | null; qui: string; persona: Persona | null } | null
  galetes: string[]
}

interface Accio {
  metode: 'GET' | 'POST'
  /** `tothom`, `compte` (qualsevol que hi hagi entrat amb un), o el rol mínim a la instància */
  per: 'tothom' | 'compte' | 'mestre' | Rol
  fes: (p: Peticio) => Promise<unknown>
}

const text = (valor: unknown, max = 200) => {
  const net = typeof valor === 'string' ? valor.trim() : ''
  return net.length <= max ? net : ''
}
/** Les contrasenyes i els PIN no es toquen: un espai també compta. */
const secret = (valor: unknown) => (typeof valor === 'string' && valor.length <= 200 ? valor : '')

export function creaBase({ definicio, consulta: demana, enCrear }: Opcions) {
  const consulta: Consulta = async (text, valors) => {
    const resposta = await demana(text, valors)
    return Array.isArray(resposta) ? resposta : (resposta as { rows: Fila[] }).rows
  }
  const p = paraules(definicio)
  const sessions = creaSessions(consulta, definicio, `PIN ${p.del}`)
  const reservades = new Set([...RESERVADES, ...(definicio.reservades ?? [])])

  const NO_HI_ES = `${majuscula(p.aquest)} no existeix.`
  const CADUCADA = 'La sessió ha caducat. Torna a entrar.'

  /** Apunta qui ha fet què. Les entrades s'esborren al cap d'un any. */
  const apunta = (instancia: Instancia | null, qui: string, que: string) =>
    consulta(
      `WITH velles AS (DELETE FROM base.registre WHERE quan < now() - interval '1 year')
       INSERT INTO base.registre (instancia_id, qui, que) VALUES ($1, $2, $3)`,
      [instancia?.id ?? null, qui, que],
    )

  function llegeixAdreca(valor: unknown) {
    const adreca = text(valor)
    if (!adreca) throw new Problema(400, "Falta l'adreça.")
    if (reservades.has(adreca))
      throw new Problema(409, "Aquesta adreça la fa servir la web. N'ha de ser una altra.")
    return adreca
  }

  function llegeixNom(valor: unknown) {
    const nom = text(valor, MAX_NOM)
    if (!nom) throw new Problema(400, `El nom ha de tenir entre 1 i ${MAX_NOM} lletres.`)
    return nom
  }

  function llegeixContrasenya(valor: unknown) {
    const contrasenya = secret(valor)
    if (contrasenya.length < MIN_CONTRASENYA)
      throw new Problema(
        400,
        `La contrasenya ha de tenir com a mínim ${MIN_CONTRASENYA} caràcters.`,
      )
    return contrasenya
  }

  function llegeixRol(valor: unknown): Rol {
    const rol = rolsDe(definicio).find((nom) => nom === valor)
    if (!rol) throw new Problema(400, 'Aquest rol no existeix.')
    return rol
  }

  async function llegeixPersona(cos: Fila, instancia: Instancia | null) {
    const [persona] = await consulta(
      `SELECT p.id, p.nom, p.mestre, a.rol,
              (SELECT count(*)::int FROM base.accessos WHERE persona_id = p.id AND instancia_id <> $2) AS altres
       FROM base.persones p LEFT JOIN base.accessos a ON a.persona_id = p.id AND a.instancia_id = $2
       WHERE p.id = $1`,
      [Number(cos.persona) || 0, instancia?.id ?? 0],
    )
    if (!persona || (instancia ? !persona.rol : !persona.mestre))
      throw new Problema(404, 'Aquesta persona ja no hi té accés.')
    return persona
  }

  /** Sense ningú amb la propietat, només un mestre podria decidir qui hi entra. */
  async function comprovaPropietat(instancia: Instancia, persona: number, acces: Peticio['acces']) {
    if (acces?.rol === 'mestre') return
    const altres = await consulta(
      `SELECT 1 FROM base.accessos WHERE instancia_id = $1 AND rol = 'propietat' AND persona_id <> $2`,
      [instancia.id, persona],
    )
    if (!altres.length)
      throw new Problema(409, 'Abans dona la propietat a algú altre: no hi pot quedar ningú sense.')
  }

  async function convida(
    { acces }: Peticio,
    de: { tipus: string; nom: string; instancia?: number; rol?: Rol; persona?: number },
  ) {
    const token = tokenNou()
    await consulta(
      `WITH vells AS (DELETE FROM base.convits WHERE caduca < now())
       INSERT INTO base.convits (token_xifrat, tipus, instancia_id, rol, persona_id, nom, fet_per)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        empremta(token),
        de.tipus,
        de.instancia ?? null,
        de.rol ?? null,
        de.persona ?? null,
        de.nom,
        acces?.persona?.id ?? null,
      ],
    )
    return token
  }

  /**
   * Un convit que encara val. El de contrasenya que ha fet la propietat deixa de valdre si aquella
   * persona ara entra a algun altre lloc: si no, des d'una instància es podria entrar a les altres.
   */
  const CONVIT_BO = `c.token_xifrat = $1 AND c.caduca > now() AND (
    c.tipus <> 'contrasenya' OR c.instancia_id IS NULL OR EXISTS (
      SELECT 1 FROM base.persones p WHERE p.id = c.persona_id AND NOT p.mestre AND NOT EXISTS (
        SELECT 1 FROM base.accessos a WHERE a.persona_id = p.id AND a.instancia_id <> c.instancia_id)))`
  const CONVIT_DOLENT = "Aquest enllaç ja s'ha fet servir o ha caducat. Demana'n un de nou."

  async function llegeixConvit(cos: Fila) {
    const [convit] = await consulta(
      `SELECT c.tipus, c.rol, c.nom, c.instancia_id, i.nom AS instancia, i.adreca,
              (SELECT usuari FROM base.persones WHERE id = c.persona_id) AS usuari
       FROM base.convits c LEFT JOIN base.instancies i ON i.id = c.instancia_id
       WHERE ${CONVIT_BO}`,
      [empremta(secret(cos.token))],
    )
    if (!convit) throw new Problema(410, CONVIT_DOLENT)
    return convit
  }

  const accions: Record<string, Accio> = {
    /** Què ha d'ensenyar la pantalla d'entrar, i qui hi ha entrat. */
    estat: {
      metode: 'GET',
      per: 'tothom',
      async fes({ request, instancia, acces, galetes }) {
        galetes.push(...(await sessions.allarga(request)))
        const [amb] = instancia
          ? await consulta(
              `SELECT EXISTS (SELECT 1 FROM base.accessos WHERE instancia_id = $1)
                   OR EXISTS (SELECT 1 FROM base.persones WHERE mestre) AS comptes`,
              [instancia.id],
            )
          : await consulta('SELECT EXISTS (SELECT 1 FROM base.persones WHERE mestre) AS comptes')
        return {
          instancia: instancia && {
            adreca: instancia.adreca,
            nom: instancia.nom,
            arxivada: instancia.arxivada,
          },
          pin: instancia ? instancia.pin_xifrat !== null : true,
          // Sense PIN, l'única manera d'entrar-hi és un compte, encara que no n'hi hagi cap
          comptes: amb.comptes || instancia?.pin_xifrat === null,
          sessio: acces && {
            qui: acces.qui,
            rol: acces.rol,
            persona: acces.persona && { nom: acces.persona.nom, usuari: acces.persona.usuari },
          },
        }
      },
    },

    entra: {
      metode: 'POST',
      per: 'tothom',
      async fes({ request, cos, instancia, galetes }) {
        if (cos.usuari !== undefined) {
          const usuari = text(cos.usuari, 30).toLowerCase()
          const contrasenya = secret(cos.contrasenya)
          if (!usuari || !contrasenya)
            throw new Problema(400, "Falten el nom d'usuari i la contrasenya.")
          const nova = await sessions.entraAmbCompte(request, usuari, contrasenya)
          if (!nova) throw new Problema(401, "El nom d'usuari o la contrasenya no són bons.")
          galetes.push(nova)
          return {}
        }
        const pin = secret(cos.pin)
        if (!pin) throw new Problema(400, 'Falta el PIN.')
        const nova = await sessions.entraAmbPin(request, instancia, pin)
        if (!nova && instancia?.arxivada)
          throw new Problema(
            410,
            `${majuscula(p.aquest)} està ${p.g('arxivat', 'arxivada')}. Ara només s'hi entra amb el PIN mestre.`,
          )
        if (!nova) throw new Problema(401, 'El PIN no és bo.')
        galetes.push(nova)
        return {}
      },
    },

    surt: {
      metode: 'POST',
      per: 'tothom',
      async fes({ request, galetes }) {
        galetes.push(...(await sessions.tanca(request)))
        return {}
      },
    },

    // Instàncies

    instancies: {
      metode: 'GET',
      per: 'mestre',
      async fes() {
        return {
          instancies: await consulta(
            `SELECT adreca, nom, arxivada IS NOT NULL AS arxivada, pin_xifrat IS NOT NULL AS pin,
                    (SELECT count(*)::int FROM base.accessos WHERE instancia_id = id) AS persones
             FROM base.instancies ORDER BY id`,
          ),
        }
      },
    },

    crea: {
      metode: 'POST',
      per: 'mestre',
      async fes(peticio) {
        const { cos, acces } = peticio
        const nom = llegeixNom(cos.nom)
        const adreca = llegeixAdreca(cos.adreca)
        const propietat = cos.propietat === undefined ? null : llegeixNom(cos.propietat)
        const pin = cos.pin === true ? pinNou() : null
        if (!pin && !propietat)
          throw new Problema(
            400,
            "Tria com s'hi entrarà: amb PIN, amb un compte o de les dues maneres.",
          )

        const [{ id }] = await ambAdreca('SELECT base.crea_instancia($1, $2, $3) AS id', [
          adreca,
          nom,
          pin && (await xifra(pin)),
        ])
        const nova = { id, adreca, nom, arxivada: false }
        try {
          await enCrear?.(nova)
          const convit =
            propietat &&
            (await convida(peticio, {
              tipus: 'acces',
              nom: propietat,
              instancia: id,
              rol: 'propietat',
            }))
          await apunta(nova, acces!.qui, `ha creat ${p.el}`)
          return { adreca, nom, pin, convit }
        } catch (error) {
          await consulta('DELETE FROM base.instancies WHERE id = $1', [id])
          throw error
        }
      },
    },

    canvia: {
      metode: 'POST',
      per: 'mestre',
      async fes({ cos, instancia, acces }) {
        if (!instancia) throw new Problema(404, NO_HI_ES)
        const nom = llegeixNom(cos.nom)
        // La que ja té no es torna a mirar: podria ser d'abans que fos reservada.
        const adreca =
          cos.adreca === instancia.adreca ? instancia.adreca : llegeixAdreca(cos.adreca)
        await ambAdreca('SELECT base.canvia_instancia($1, $2, $3)', [instancia.id, adreca, nom])
        const canvis = [
          nom !== instancia.nom && `el nom a «${nom}»`,
          adreca !== instancia.adreca && `l'adreça a /${adreca}`,
        ].filter(Boolean)
        if (canvis.length) await apunta(instancia, acces!.qui, `ha canviat ${canvis.join(' i ')}`)
        return { adreca, nom }
      },
    },

    arxiva: {
      metode: 'POST',
      per: 'mestre',
      async fes({ cos, instancia, acces }) {
        if (!instancia) throw new Problema(404, NO_HI_ES)
        const arxiva = cos.arxivada === true
        await consulta(
          `WITH fora AS (DELETE FROM base.sessions WHERE instancia_id = $1 AND $2::boolean)
           UPDATE base.instancies SET arxivada = CASE WHEN $2::boolean THEN COALESCE(arxivada, now()) END
           WHERE id = $1`,
          [instancia.id, arxiva],
        )
        await apunta(instancia, acces!.qui, `ha ${arxiva ? 'arxivat' : 'desarxivat'} ${p.el}`)
        return {}
      },
    },

    /** Per sempre, amb tot el que l'eina hi tingui lligat. Abans ha d'estar arxivada. */
    esborra: {
      metode: 'POST',
      per: 'mestre',
      async fes({ cos, instancia }) {
        if (!instancia) throw new Problema(404, NO_HI_ES)
        if (!instancia.arxivada) throw new Problema(409, `Abans has d'arxivar ${p.el}.`)
        if (text(cos.adreca) !== instancia.adreca)
          throw new Problema(400, "L'adreça no és aquesta. No s'ha esborrat res.")
        // Qui només entrava aquí es queda sense compte, com quan se li treu l'últim accés
        await consulta(
          `WITH sense AS (DELETE FROM base.persones p WHERE NOT mestre
             AND EXISTS (SELECT 1 FROM base.accessos WHERE persona_id = p.id AND instancia_id = $1)
             AND NOT EXISTS (SELECT 1 FROM base.accessos WHERE persona_id = p.id AND instancia_id <> $1))
           DELETE FROM base.instancies WHERE id = $1 AND arxivada IS NOT NULL`,
          [instancia.id],
        )
        return {}
      },
    },

    // Qui hi entra

    acces: {
      metode: 'GET',
      per: 'propietat',
      async fes({ instancia, acces }) {
        return {
          pin: instancia!.pin_xifrat !== null,
          persones: await consulta(
            `SELECT p.id, p.nom, p.usuari, a.rol, p.id = $2::integer AS jo,
                    -- La contrasenya de qui també entra a altres llocs, només la refà un mestre
                    ($3::boolean OR NOT p.mestre AND NOT EXISTS (
                      SELECT 1 FROM base.accessos b WHERE b.persona_id = p.id AND b.instancia_id <> $1
                    )) AS contrasenya
             FROM base.accessos a JOIN base.persones p ON p.id = a.persona_id
             WHERE a.instancia_id = $1 ORDER BY p.nom, p.id`,
            [instancia!.id, acces!.persona?.id ?? null, acces!.rol === 'mestre'],
          ),
          convits: await consulta(
            `SELECT id, tipus, nom, rol, caduca FROM base.convits
             WHERE instancia_id = $1 AND caduca > now() ORDER BY id`,
            [instancia!.id],
          ),
        }
      },
    },

    pin: {
      metode: 'POST',
      per: 'propietat',
      async fes({ cos, instancia, acces }) {
        const nou = cos.treu === true ? null : pinNou()
        if (!nou) {
          const amb = await consulta(
            `SELECT 1 FROM base.accessos WHERE instancia_id = $1 AND rol = 'propietat'`,
            [instancia!.id],
          )
          if (!amb.length)
            throw new Problema(
              409,
              'Abans algú ha de tenir un compte amb la propietat: si no, no hi podria entrar ningú.',
            )
        }
        await consulta(
          `WITH canvi AS (UPDATE base.instancies SET pin_xifrat = $2 WHERE id = $1),
                fora AS (DELETE FROM base.sessions WHERE instancia_id = $1)
           DELETE FROM base.intents WHERE clau = 'instancia:' || $1::integer`,
          [instancia!.id, nou && (await xifra(nou))],
        )
        await apunta(instancia, acces!.qui, nou ? 'ha fet un PIN nou' : 'ha tret el PIN')
        return { pin: nou }
      },
    },

    convida: {
      metode: 'POST',
      per: 'propietat',
      async fes(peticio) {
        const { cos, instancia, acces } = peticio
        const nom = llegeixNom(cos.nom)
        const rol = llegeixRol(cos.rol)
        const token = await convida(peticio, { tipus: 'acces', nom, rol, instancia: instancia!.id })
        await apunta(instancia, acces!.qui, `ha convidat ${nom} (${NOM_ROL[rol].toLowerCase()})`)
        return { convit: token }
      },
    },

    'anulla-convit': {
      metode: 'POST',
      per: 'propietat',
      async fes({ cos, instancia, acces }) {
        const [convit] = await consulta(
          'DELETE FROM base.convits WHERE id = $1 AND instancia_id = $2 RETURNING nom',
          [Number(cos.id) || 0, instancia!.id],
        )
        if (convit) await apunta(instancia, acces!.qui, `ha anul·lat l'enllaç de ${convit.nom}`)
        return {}
      },
    },

    'canvia-rol': {
      metode: 'POST',
      per: 'propietat',
      async fes({ cos, instancia, acces }) {
        const persona = await llegeixPersona(cos, instancia)
        const rol = llegeixRol(cos.rol)
        if (rol === persona.rol) return {}
        if (persona.rol === 'propietat') await comprovaPropietat(instancia!, persona.id, acces)
        await consulta(
          // Els enllaços que havia fet amb la propietat ja no valen
          `WITH fora AS (DELETE FROM base.convits WHERE fet_per = $1 AND instancia_id = $2)
           UPDATE base.accessos SET rol = $3 WHERE persona_id = $1 AND instancia_id = $2`,
          [persona.id, instancia!.id, rol],
        )
        await apunta(
          instancia,
          acces!.qui,
          `ha canviat el rol de ${persona.nom} a ${NOM_ROL[rol].toLowerCase()}`,
        )
        return {}
      },
    },

    /** Treu algú. Si no li queda cap altre accés, el seu compte s'esborra. */
    treu: {
      metode: 'POST',
      per: 'propietat',
      async fes({ cos, instancia, acces }) {
        const persona = await llegeixPersona(cos, instancia)
        if (persona.rol === 'propietat') await comprovaPropietat(instancia!, persona.id, acces)
        await consulta(
          `WITH fora AS (DELETE FROM base.accessos WHERE persona_id = $1 AND instancia_id = $2),
                enllacos AS (DELETE FROM base.convits WHERE fet_per = $1 AND instancia_id = $2)
           DELETE FROM base.persones p WHERE id = $1 AND NOT mestre AND NOT EXISTS (
             SELECT 1 FROM base.accessos WHERE persona_id = p.id AND instancia_id <> $2)`,
          [persona.id, instancia!.id],
        )
        await apunta(instancia, acces!.qui, `ha tret l'accés a ${persona.nom}`)
        return {}
      },
    },

    contrasenya: {
      metode: 'POST',
      per: 'propietat',
      async fes(peticio) {
        const { cos, instancia, acces } = peticio
        const persona = await llegeixPersona(cos, instancia)
        const mestre = acces!.rol === 'mestre'
        if (!mestre && (persona.mestre || persona.altres))
          throw new Problema(
            403,
            `${persona.nom} també entra a altres llocs. L'enllaç l'ha de fer un compte mestre.`,
          )
        const token = await convida(peticio, {
          tipus: 'contrasenya',
          nom: persona.nom,
          persona: persona.id,
          instancia: mestre ? undefined : instancia!.id,
        })
        await apunta(instancia, acces!.qui, `ha fet un enllaç de contrasenya per a ${persona.nom}`)
        return { convit: token }
      },
    },

    registre: {
      metode: 'GET',
      per: 'propietat',
      async fes({ instancia }) {
        return {
          registre: await consulta(
            `SELECT id::int, qui, que, quan FROM base.registre WHERE instancia_id = $1 ORDER BY id DESC LIMIT 100`,
            [instancia!.id],
          ),
        }
      },
    },

    // Mestres

    mestres: {
      metode: 'GET',
      per: 'mestre',
      async fes({ acces }) {
        return {
          persones: await consulta(
            `SELECT id, nom, usuari, id = $1::integer AS jo FROM base.persones WHERE mestre ORDER BY nom, id`,
            [acces!.persona?.id ?? null],
          ),
          convits: await consulta(
            `SELECT id, tipus, nom, caduca FROM base.convits
             WHERE instancia_id IS NULL AND caduca > now() ORDER BY id`,
          ),
        }
      },
    },

    'convida-mestre': {
      metode: 'POST',
      per: 'mestre',
      async fes(peticio) {
        const nom = llegeixNom(peticio.cos.nom)
        return { convit: await convida(peticio, { tipus: 'mestre', nom }) }
      },
    },

    'anulla-convit-mestre': {
      metode: 'POST',
      per: 'mestre',
      async fes({ cos }) {
        await consulta('DELETE FROM base.convits WHERE id = $1 AND instancia_id IS NULL', [
          Number(cos.id) || 0,
        ])
        return {}
      },
    },

    'contrasenya-mestre': {
      metode: 'POST',
      per: 'mestre',
      async fes(peticio) {
        const persona = await llegeixPersona(peticio.cos, null)
        return {
          convit: await convida(peticio, {
            tipus: 'contrasenya',
            nom: persona.nom,
            persona: persona.id,
          }),
        }
      },
    },

    'treu-mestre': {
      metode: 'POST',
      per: 'mestre',
      async fes({ cos }) {
        const persona = await llegeixPersona(cos, null)
        await consulta(
          `WITH fora AS (DELETE FROM base.persones p WHERE id = $1 AND NOT EXISTS (
                  SELECT 1 FROM base.accessos WHERE persona_id = p.id) RETURNING id),
                enllacos AS (DELETE FROM base.convits WHERE fet_per = $1 AND NOT EXISTS (SELECT 1 FROM fora))
           UPDATE base.persones SET mestre = false WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM fora)`,
          [persona.id],
        )
        return {}
      },
    },

    /** Tanca les altres sessions del PIN mestre, per si el d'abans havia corregut massa. */
    'pin-mestre': {
      metode: 'POST',
      per: 'mestre',
      async fes({ request, cos }) {
        const pin = secret(cos.pin)
        if (pin.length < MIN_PIN_MESTRE)
          throw new Problema(400, `Ha de tenir com a mínim ${MIN_PIN_MESTRE} caràcters.`)
        // Qui tingués el PIN d'aquella instància entraria a totes
        for (const { pin_xifrat } of await consulta(
          'SELECT pin_xifrat FROM base.instancies WHERE pin_xifrat IS NOT NULL',
        ))
          if (await coincideix(pin, pin_xifrat))
            throw new Problema(409, `Aquest ja és el PIN d'${p.un}. N'ha de ser un altre.`)
        await consulta(
          `WITH canvi AS (INSERT INTO base.mestre (pin_xifrat) VALUES ($1)
                          ON CONFLICT (id) DO UPDATE SET pin_xifrat = excluded.pin_xifrat)
           DELETE FROM base.sessions WHERE persona_id IS NULL AND instancia_id IS NULL
             AND token_xifrat <> ALL ($2::text[])`,
          [await xifra(pin), sessions.deTokens(request, null)],
        )
        return {}
      },
    },

    // Enllaços i el propi compte

    'mira-convit': {
      metode: 'POST',
      per: 'tothom',
      async fes({ cos, acces }) {
        const { tipus, rol, nom, instancia, usuari } = await llegeixConvit(cos)
        return {
          tipus,
          rol,
          nom,
          usuari,
          instancia: tipus === 'acces' ? instancia : null,
          jo: acces?.persona ? { nom: acces.persona.nom, usuari: acces.persona.usuari } : null,
        }
      },
    },

    /** Amb `usuari`, fa un compte. Sense, el convit és per al compte que hi ha entrat. */
    accepta: {
      metode: 'POST',
      per: 'tothom',
      async fes({ request, cos, acces, galetes }) {
        const convit = await llegeixConvit(cos)
        const token = empremta(secret(cos.token))
        const desti = convit.adreca ? `/${convit.adreca}/admin` : '/gestio'

        if (convit.tipus === 'contrasenya') {
          const contrasenya = await xifra(llegeixContrasenya(cos.contrasenya))
          const [persona] = await consulta(
            `WITH c AS (DELETE FROM base.convits c WHERE ${CONVIT_BO} AND c.tipus = 'contrasenya' RETURNING c.persona_id),
                  sessions AS (DELETE FROM base.sessions WHERE persona_id IN (SELECT persona_id FROM c)),
                  intents AS (DELETE FROM base.intents WHERE clau IN (
                    SELECT 'compte:' || usuari FROM base.persones WHERE id IN (SELECT persona_id FROM c)))
             UPDATE base.persones SET contrasenya_xifrada = $2 WHERE id IN (SELECT persona_id FROM c)
             RETURNING id, mestre, (
               SELECT i.adreca FROM base.accessos a JOIN base.instancies i ON i.id = a.instancia_id
               WHERE a.persona_id = persones.id ORDER BY i.id LIMIT 1) AS adreca`,
            [token, contrasenya],
          )
          if (!persona) throw new Problema(410, CONVIT_DOLENT)
          galetes.push(await sessions.obre(request, { persona: persona.id }))
          return { desti: persona.adreca ? `/${persona.adreca}/admin` : '/gestio' }
        }

        if (cos.usuari === undefined) {
          const persona = acces?.persona
          if (!persona) throw new Problema(401, 'Entra amb el teu compte per acceptar-lo.')
          if (convit.tipus === 'acces') {
            const ja = await consulta(
              'SELECT 1 FROM base.accessos WHERE persona_id = $1 AND instancia_id = $2',
              [persona.id, convit.instancia_id],
            )
            if (ja.length)
              throw new Problema(
                409,
                "Aquest compte ja hi té accés. Si l'enllaç és per a algú altre, surt abans.",
              )
          }
          const [fet] = await consulta(
            `WITH c AS (DELETE FROM base.convits c WHERE ${CONVIT_BO} AND c.tipus <> 'contrasenya' RETURNING c.*),
                  acces AS (INSERT INTO base.accessos (persona_id, instancia_id, rol)
                            SELECT $2, instancia_id, rol FROM c WHERE tipus = 'acces'),
                  mestre AS (UPDATE base.persones SET mestre = true
                             WHERE id = $2 AND EXISTS (SELECT 1 FROM c WHERE tipus = 'mestre'))
             SELECT instancia_id FROM c`,
            [token, persona.id],
          )
          if (!fet) throw new Problema(410, CONVIT_DOLENT)
          await apuntaEntrada(convit, persona.nom)
          return { desti }
        }

        const usuari = text(cos.usuari, 30).toLowerCase()
        if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(usuari))
          throw new Problema(
            400,
            "El nom d'usuari ha de tenir de 3 a 30 lletres sense accents, números, punts o guions.",
          )
        const nom = llegeixNom(cos.nom)
        const contrasenya = await xifra(llegeixContrasenya(cos.contrasenya))
        const [persona] = await consulta(
          `WITH c AS (DELETE FROM base.convits c WHERE ${CONVIT_BO} AND c.tipus <> 'contrasenya' RETURNING c.*),
                nova AS (INSERT INTO base.persones (usuari, nom, contrasenya_xifrada, mestre)
                         SELECT $2, $3, $4, tipus = 'mestre' FROM c RETURNING id),
                acces AS (INSERT INTO base.accessos (persona_id, instancia_id, rol)
                          SELECT nova.id, c.instancia_id, c.rol FROM nova, c WHERE c.tipus = 'acces')
           SELECT id FROM nova`,
          [token, usuari, nom, contrasenya],
        ).catch((error) => {
          if (codiDe(error) === '23505')
            throw new Problema(409, "Aquest nom d'usuari ja el té algú. Prova'n un altre.")
          throw error
        })
        if (!persona) throw new Problema(410, CONVIT_DOLENT)
        galetes.push(await sessions.obre(request, { persona: persona.id }))
        await apuntaEntrada(convit, nom)
        return { desti }
      },
    },

    /** Les instàncies on entra qui té un compte. */
    'les-meves': {
      metode: 'GET',
      per: 'compte',
      async fes({ acces }) {
        return {
          instancies: await consulta(
            `SELECT i.adreca, i.nom, a.rol FROM base.accessos a JOIN base.instancies i ON i.id = a.instancia_id
             WHERE a.persona_id = $1 AND i.arxivada IS NULL ORDER BY i.nom, i.id`,
            [acces!.persona!.id],
          ),
        }
      },
    },

    /** Canvia la contrasenya pròpia i tanca les altres sessions. */
    'la-meva-contrasenya': {
      metode: 'POST',
      per: 'compte',
      async fes({ request, cos, acces }) {
        const { id, usuari } = acces!.persona!
        const nova = llegeixContrasenya(cos.nova)
        const bona = await sessions.ambLimit(`compte:${usuari}`, async () => {
          const [persona] = await consulta(
            'SELECT contrasenya_xifrada FROM base.persones WHERE id = $1',
            [id],
          )
          return (await coincideix(secret(cos.ara), persona?.contrasenya_xifrada)) || null
        })
        if (!bona) throw new Problema(400, "La contrasenya d'ara no és aquesta.")
        await consulta(
          `WITH canvi AS (UPDATE base.persones SET contrasenya_xifrada = $2 WHERE id = $1),
                enllacos AS (DELETE FROM base.convits WHERE persona_id = $1)
           DELETE FROM base.sessions WHERE persona_id = $1 AND token_xifrat <> ALL ($3::text[])`,
          [id, await xifra(nova), sessions.deTokens(request, null)],
        )
        return {}
      },
    },
  }

  const apuntaEntrada = async (convit: Fila, nom: string) => {
    if (convit.tipus === 'acces')
      await apunta(
        { id: convit.instancia_id } as Instancia,
        nom,
        `ha acceptat l'enllaç (${NOM_ROL[convit.rol as Rol].toLowerCase()})`,
      )
  }

  /** Què es diu quan la base de dades no accepta una adreça */
  const DE_LA_BD: Record<string, [number, string]> = {
    23505: [409, `Aquesta adreça ja és d'${p.altre}, o ho ha estat.`],
    23514: [
      400,
      "L'adreça ha de tenir de 2 a 30 lletres sense accents, números o guions, i començar amb una lletra.",
    ],
  }
  const ambAdreca: Consulta = (consultaSql, valors) =>
    consulta(consultaSql, valors).catch((error) => {
      const conegut = DE_LA_BD[codiDe(error) ?? '']
      throw conegut ? new Problema(...conegut) : error
    })

  async function aten(request: Request): Promise<Response> {
    const galetes: string[] = []
    const respon = (cos: unknown, estat = 200) => {
      const headers = new Headers({
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      })
      for (const una of galetes) headers.append('set-cookie', una)
      return new Response(JSON.stringify(cos), { status: estat, headers })
    }
    try {
      const url = new URL(request.url)
      const nomAccio = url.searchParams.get('accio') ?? ''
      const accio = Object.hasOwn(accions, nomAccio) ? accions[nomAccio] : null
      if (!accio || accio.metode !== request.method) throw new Problema(404, 'Això no existeix.')
      comprovaOrigen(request)

      const llegit: unknown =
        request.method === 'POST' ? await request.json().catch(() => null) : {}
      if (!llegit || typeof llegit !== 'object' || Array.isArray(llegit))
        throw new Problema(400, 'La petició no és bona.')

      const adreca = url.searchParams.get('instancia')
      const instancia = adreca === null ? null : await buscaInstancia(consulta, adreca)
      if (adreca !== null && !instancia) throw new Problema(404, NO_HI_ES)

      const acces = await sessions.qui(request, instancia)
      if (accio.per !== 'tothom') {
        if (!acces) throw new Problema(401, CADUCADA)
        if (accio.per === 'compte') {
          if (!acces.persona) throw new Problema(403, 'Només per a qui té un compte.')
        } else {
          if (accio.per !== 'mestre' && !instancia) throw new Problema(404, NO_HI_ES)
          if (!potFer(acces.rol, accio.per)) throw new Problema(403, 'No tens permís per fer això.')
        }
      }
      return respon(await accio.fes({ request, cos: llegit as Fila, instancia, acces, galetes }))
    } catch (error) {
      if (error instanceof Problema) return respon({ error: error.message }, error.estat)
      console.error('utils-base:', error)
      return respon({ error: 'El servidor ha fallat. Torna-ho a provar.' }, 500)
    }
  }

  return {
    /** Per a `api/base.ts`: `export const { GET, POST } = base` */
    GET: aten,
    POST: aten,

    /**
     * Per a les funcions de l'eina. Torna qui fa la petició i amb quin rol, o la resposta
     * que s'ha d'enviar si no hi pot fer res:
     *
     *   const acces = await base.exigeix(request, adreca, 'administracio')
     *   if (acces instanceof Response) return acces
     */
    async exigeix(
      request: Request,
      adreca: string,
      rol: Rol | 'mestre',
    ): Promise<Acces | Response> {
      try {
        comprovaOrigen(request)
        const instancia = await buscaInstancia(consulta, adreca)
        if (!instancia) throw new Problema(404, NO_HI_ES)
        const acces = await sessions.qui(request, instancia)
        if (!acces) throw new Problema(401, CADUCADA)
        if (!potFer(acces.rol, rol)) throw new Problema(403, 'No tens permís per fer això.')
        return { ...acces, rol: acces.rol!, instancia: publica(instancia) }
      } catch (error) {
        if (error instanceof Problema) return deProblema(error)
        throw error
      }
    },

    /**
     * Per al que veu tothom. Torna la instància, per l'adreça que té o que ha tingut, o la
     * resposta que s'ha d'enviar. Una d'arxivada només la veu qui és mestre: així la pot preparar.
     */
    async visible(request: Request, adreca: string): Promise<Instancia | Response> {
      const instancia = await buscaInstancia(consulta, adreca)
      if (!instancia) return deProblema(new Problema(404, NO_HI_ES))
      if (instancia.arxivada && (await sessions.qui(request, instancia))?.rol !== 'mestre')
        return deProblema(
          new Problema(410, `${majuscula(p.aquest)} ja no és ${p.g('obert', 'oberta')}.`),
        )
      return publica(instancia)
    },

    /**
     * Canvia el nom de la instància des d'una pàgina de l'eina, per a quan també és el títol que
     * veu tothom. Torna la resposta que s'ha d'enviar si el nom no és bo.
     */
    async canviaNom({ instancia, qui }: Acces, valor: unknown): Promise<Response | null> {
      try {
        const nom = llegeixNom(valor)
        if (nom === instancia.nom) return null
        await consulta('UPDATE base.instancies SET nom = $2 WHERE id = $1', [instancia.id, nom])
        await apunta(instancia, qui, `ha canviat el nom a «${nom}»`)
        return null
      } catch (error) {
        if (error instanceof Problema) return deProblema(error)
        throw error
      }
    },

    /** Afegeix una línia al registre: `base.apunta(acces, 'ha desat els preus')` */
    apunta: (acces: Acces, que: string) => apunta(acces.instancia, acces.qui, que),

    /** Per a les proves: cada acció amb el rol mínim que demana */
    permisos: () => Object.entries(accions).map(([nom, { metode, per }]) => ({ nom, metode, per })),
  }
}

const publica = ({ id, adreca, nom, arxivada }: InstanciaPrivada): Instancia => ({
  id,
  adreca,
  nom,
  arxivada,
})

/** Sense desar: un navegador es guardaria un 410 per sempre, i la instància pot tornar. */
const deProblema = ({ message, estat }: Problema) =>
  Response.json({ error: message }, { status: estat, headers: { 'cache-control': 'no-store' } })

const codiDe = (error: unknown): string | undefined => {
  const { code, cause } = (error ?? {}) as { code?: string; cause?: { code?: string } }
  return code ?? cause?.code
}
