import { creaBase, type Instancia } from '../servidor/index'
import { bdNova, PIN_MESTRE } from './bd'
import { navegador, type Navegador } from './navegador'

export const CONTRASENYA = 'una-de-ben-llarga'

/** Una eina de casals acabada d'instal·lar, amb qui és mestre a dins. */
export async function eina(opcions: { enCrear?: (instancia: Instancia) => Promise<unknown> } = {}) {
  const { bd, consulta, migraUnAltreCop } = await bdNova()
  const base = creaBase({
    definicio: {
      nom: 'casal',
      plural: 'casals',
      genere: 'm',
      reservades: ['ajuda'],
      moderacio: 'Mira els missatges',
    },
    consulta,
    ...opcions,
  })
  const obre = () => navegador(base)
  const mestre = obre()
  await mestre.fes('entra', { pin: PIN_MESTRE })

  /** Convida algú i ho accepta amb un compte nou. */
  async function persona(usuari: string, instancia: string, rol: string): Promise<Navegador> {
    const { cos } = await mestre.fes('convida', { nom: usuari, rol }, instancia)
    const qui = obre()
    const { estat } = await qui.fes('accepta', {
      token: cos.convit,
      usuari,
      nom: usuari,
      contrasenya: CONTRASENYA,
    })
    if (estat !== 200) throw new Error(`No s'ha pogut fer el compte de ${usuari}`)
    return qui
  }

  const idDe = async (usuari: string) =>
    (await consulta('SELECT id FROM base.persones WHERE usuari = $1', [usuari]))[0]?.id as
      number | undefined

  return { bd, base, consulta, migraUnAltreCop, obre, mestre, persona, idDe }
}
