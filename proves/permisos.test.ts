import { beforeAll, describe, expect, it } from 'vitest'
import type { Navegador } from './navegador'
import { eina } from './preparat'

type Eina = Awaited<ReturnType<typeof eina>>
let e: Eina
const qui = {} as Record<string, Navegador>

beforeAll(async () => {
  e = await eina()
  const { mestre, obre, persona } = e
  const { cos } = await mestre.fes('crea', { nom: 'Mar', adreca: 'mar', pin: true })
  const altre = await mestre.fes('crea', { nom: 'Bosc', adreca: 'bosc', pin: true })
  await mestre.fes('crea', { nom: 'Vell', adreca: 'vell', pin: true })
  qui.ningu = obre()
  qui.pin = obre()
  await qui.pin.fes('entra', { pin: cos.pin }, 'mar')
  qui.propietat = await persona('pili', 'mar', 'propietat')
  qui.administracio = await persona('adam', 'mar', 'administracio')
  qui.moderacio = await persona('mim', 'mar', 'moderacio')
  // Gent que mana, però en un altre casal
  qui.altrePin = obre()
  await qui.altrePin.fes('entra', { pin: altre.cos.pin }, 'bosc')
  qui.altrePropietat = await persona('oriol', 'bosc', 'propietat')
  // Una galeta inventada
  qui.inventat = obre()
  qui.inventat.galetes.set('__Host-utils_sessio', 'a'.repeat(43))
  qui.inventat.galetes.set('__Host-utils_pin_1', 'b'.repeat(43))
})

/** Qui hauria de poder fer una acció que demana aquest rol a «mar» */
const PODEN: Record<string, string[]> = {
  mestre: [],
  propietat: ['propietat'],
  administracio: ['propietat', 'administracio', 'pin'],
  moderacio: ['propietat', 'administracio', 'pin', 'moderacio'],
  compte: ['propietat', 'administracio', 'moderacio', 'altrePropietat'],
}

describe('qui pot fer què', () => {
  // Escrit a part expressament: si algú canvia el rol d'una acció, s'ha de canviar aquí també
  it('cada acció demana el rol que toca', () => {
    const per: Record<string, string[]> = {}
    for (const accio of e.base.permisos()) (per[accio.per] ??= []).push(accio.nom)
    for (const noms of Object.values(per)) noms.sort()
    expect(per).toEqual({
      tothom: ['accepta', 'entra', 'estat', 'mira-convit', 'surt'],
      compte: ['la-meva-contrasenya', 'les-meves'],
      propietat: [
        'acces',
        'anulla-convit',
        'canvia-rol',
        'contrasenya',
        'convida',
        'pin',
        'registre',
        'treu',
      ],
      mestre: [
        'anulla-convit-mestre',
        'arxiva',
        'canvia',
        'contrasenya-mestre',
        'convida-mestre',
        'crea',
        'esborra',
        'instancies',
        'mestres',
        'pin-mestre',
        'treu-mestre',
      ],
    })
  })

  it('cap acció no deixa passar qui no toca', async () => {
    const accions = e.base.permisos().filter((accio) => accio.per !== 'tothom')
    expect(accions.length).toBeGreaterThan(15)
    for (const { nom, metode, per } of accions)
      for (const [clau, navega] of Object.entries(qui)) {
        if (PODEN[per].includes(clau)) continue
        const { estat } =
          metode === 'GET' ? await navega.llegeix(nom, 'mar') : await navega.fes(nom, {}, 'mar')
        expect([401, 403], `${clau} → ${nom}`).toContain(estat)
      }
  })

  it('qui sí que pot, no topa amb el permís', async () => {
    for (const nom of ['acces', 'registre'])
      expect((await qui.propietat.llegeix(nom, 'mar')).estat, nom).toBe(200)
    // Sense cap dada, arriba a l'acció i es queixa del que hi falta
    expect((await qui.propietat.fes('convida', {}, 'mar')).estat).toBe(400)
    expect((await qui.moderacio.fes('la-meva-contrasenya', {})).estat).toBe(400)
  })

  it("les funcions de l'eina demanen el rol que diuen", async () => {
    const rolA = async (clau: string, adreca: string, rol: 'administracio' | 'mestre') => {
      const navega = clau === 'mestre' ? e.mestre : qui[clau]
      const acces = await e.base.exigeix(navega.peticio('GET', '/api/preus'), adreca, rol)
      return acces instanceof Response ? acces.status : `${acces.qui}: ${acces.rol}`
    }
    expect(await rolA('mestre', 'mar', 'mestre')).toBe('PIN mestre: mestre')
    expect(await rolA('propietat', 'mar', 'administracio')).toBe('pili: propietat')
    expect(await rolA('pin', 'mar', 'administracio')).toBe('PIN del casal: administracio')
    expect(await rolA('moderacio', 'mar', 'administracio')).toBe(403)
    expect(await rolA('altrePropietat', 'mar', 'administracio')).toBe(403)
    expect(await rolA('altrePin', 'mar', 'administracio')).toBe(401)
    expect(await rolA('ningu', 'mar', 'administracio')).toBe(401)
    expect(await rolA('mestre', 'no-hi-es', 'mestre')).toBe(404)
  })

  it('mai no surt cap PIN ni contrasenya xifrats', async () => {
    for (const [accio, instancia] of [
      ['estat', 'mar'],
      ['instancies'],
      ['acces', 'mar'],
      ['mestres'],
      ['registre', 'mar'],
    ])
      expect(JSON.stringify((await e.mestre.llegeix(accio, instancia)).cos)).not.toMatch(
        /xifra|[0-9a-f]{32}/,
      )
  })
})

describe('peticions estranyes', () => {
  it("no canvia res des d'un altre subdomini", async () => {
    const { mestre } = e
    for (const origen of ['https://altra.utils.cat', 'null', null]) {
      const { estat } = await mestre.envia(
        mestre.peticio('POST', '/api/base?accio=arxiva&instancia=mar', { arxivada: true }, origen),
      )
      expect(estat, String(origen)).toBe(403)
      const acces = await e.base.exigeix(
        mestre.peticio('POST', '/api/preus', {}, origen),
        'mar',
        'mestre',
      )
      expect((acces as Response).status).toBe(403)
    }
  })

  it('no fa accions que no existeixen, ni amb el mètode que no toca', async () => {
    const { mestre } = e
    for (const nom of ['', 'constructor', 'toString', 'no-hi-es'])
      expect((await mestre.fes(nom)).estat, nom).toBe(404)
    expect((await mestre.llegeix('arxiva', 'mar')).estat).toBe(404)
    expect((await mestre.fes('entra', [])).estat).toBe(400)
    expect((await mestre.llegeix('estat', 'no-hi-es')).estat).toBe(404)
  })
})
