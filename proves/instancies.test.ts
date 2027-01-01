import { beforeAll, describe, expect, it } from 'vitest'
import { bdNova, PIN_MESTRE } from './bd'
import { eina } from './preparat'

let e: Awaited<ReturnType<typeof eina>>
const creades: string[] = []

beforeAll(async () => {
  e = await eina({
    async enCrear({ adreca }) {
      if (adreca === 'malament') throw new Error('La eina ha fallat')
      creades.push(adreca)
    },
  })
})

describe('les instàncies', () => {
  it("se'n creen amb PIN, amb compte o amb tot", async () => {
    const pin = await e.mestre.fes('crea', { nom: ' Mar ', adreca: 'mar', pin: true })
    expect(pin.cos).toEqual({
      nom: 'Mar',
      adreca: 'mar',
      pin: expect.stringMatching(/^\d{8}$/),
      convit: null,
    })
    const compte = await e.mestre.fes('crea', { nom: 'Riu', adreca: 'riu', propietat: 'Pau' })
    expect(compte.cos).toMatchObject({ pin: null, convit: expect.any(String) })
    expect((await e.mestre.fes('crea', { nom: 'Res', adreca: 'res' })).estat).toBe(400)
    expect(creades).toEqual(['mar', 'riu'])
  })

  it("si l'eina no la pot preparar, no queda a mitges", async () => {
    const { estat } = await e.mestre.fes('crea', { nom: 'X', adreca: 'malament', pin: true })
    expect(estat).toBe(500)
    expect((await e.mestre.llegeix('estat', 'malament')).estat).toBe(404)
  })

  it("no repeteix adreces ni n'accepta de dolentes", async () => {
    const amb = async (adreca: string) =>
      (await e.mestre.fes('crea', { nom: 'X', adreca, pin: true })).estat
    expect(await amb('mar')).toBe(409)
    for (const reservada of ['gestio', 'convit', 'api', 'ajuda'])
      expect(await amb(reservada)).toBe(409)
    for (const dolenta of ['a', 'Mar', 'amb espai', '2027', 'acaba-', 'à', 'a'.repeat(31)])
      expect(await amb(dolenta), dolenta).toBe(400)
  })

  it("l'eina en pot canviar el nom, i queda apuntat", async () => {
    await e.mestre.fes('crea', { nom: 'Bosc', adreca: 'bosc', pin: true })
    const acces = await e.base.exigeix(e.mestre.peticio('POST', '/'), 'bosc', 'administracio')
    if (acces instanceof Response) throw new Error('No hi entra')
    for (const dolent of ['', '  ', 'x'.repeat(81), undefined, 3])
      expect((await e.base.canviaNom(acces, dolent))?.status).toBe(400)
    expect(await e.base.canviaNom(acces, 'Bosc')).toBeNull()
    expect(await e.base.canviaNom(acces, ' Bosc 2027 ')).toBeNull()
    expect((await e.mestre.llegeix('estat', 'bosc')).cos.instancia.nom).toBe('Bosc 2027')
    const { registre } = (await e.mestre.llegeix('registre', 'bosc')).cos
    expect(registre.map(({ que }: { que: string }) => que)).toEqual([
      'ha canviat el nom a «Bosc 2027»',
      'ha creat el casal',
    ])
  })

  it("l'adreça vella hi continua portant, i no la pot agafar ningú més", async () => {
    await e.mestre.fes('canvia', { nom: 'Mar 2027', adreca: 'platja' }, 'mar')
    expect((await e.obre().llegeix('estat', 'mar')).cos.instancia).toEqual({
      adreca: 'platja',
      nom: 'Mar 2027',
      arxivada: false,
    })
    expect((await e.mestre.fes('crea', { nom: 'X', adreca: 'mar', pin: true })).estat).toBe(409)
    expect((await e.mestre.fes('canvia', { nom: 'Riu', adreca: 'mar' }, 'riu')).estat).toBe(409)
    // Però pot tornar a la que tenia
    expect((await e.mestre.fes('canvia', { nom: 'Mar', adreca: 'mar' }, 'platja')).estat).toBe(200)
  })

  it('arxivada, només la veu qui és mestre; i torna com estava', async () => {
    const { cos } = await e.mestre.fes('crea', { nom: 'Neu', adreca: 'neu', pin: true })
    const pin = e.obre()
    await pin.fes('entra', { pin: cos.pin }, 'neu')
    const compte = await e.persona('nora', 'neu', 'propietat')

    await e.mestre.fes('arxiva', { arxivada: true }, 'neu')
    expect((await pin.llegeix('estat', 'neu')).cos.sessio).toBeNull()
    expect((await pin.fes('entra', { pin: cos.pin }, 'neu')).estat).toBe(410)
    expect((await compte.llegeix('acces', 'neu')).estat).toBe(403)
    expect((await e.mestre.llegeix('acces', 'neu')).estat).toBe(200)
    expect((await e.obre().fes('entra', { pin: PIN_MESTRE }, 'neu')).estat).toBe(200)
    const veu = async (qui: typeof pin) => {
      const vista = await e.base.visible(qui.peticio('GET', '/api/preus'), 'neu')
      return vista instanceof Response
        ? [vista.status, vista.headers.get('cache-control')]
        : vista.nom
    }
    expect(await veu(e.obre())).toEqual([410, 'no-store'])
    expect(await veu(compte)).toEqual([410, 'no-store'])
    expect(await veu(e.mestre)).toBe('Neu')

    await e.mestre.fes('arxiva', { arxivada: false }, 'neu')
    expect((await pin.fes('entra', { pin: cos.pin }, 'neu')).estat).toBe(200)
    expect((await compte.llegeix('acces', 'neu')).estat).toBe(200)
    expect(await veu(e.obre())).toBe('Neu')
  })
})

describe('el PIN', () => {
  it('el nou fa fora qui havia entrat amb el vell', async () => {
    const { cos } = await e.mestre.fes('crea', { nom: 'Llac', adreca: 'llac', pin: true })
    const qui = e.obre()
    await qui.fes('entra', { pin: cos.pin }, 'llac')
    const nou = await e.mestre.fes('pin', {}, 'llac')
    expect((await qui.llegeix('estat', 'llac')).cos.sessio).toBeNull()
    expect((await qui.fes('entra', { pin: cos.pin }, 'llac')).estat).toBe(401)
    expect((await qui.fes('entra', { pin: nou.cos.pin }, 'llac')).estat).toBe(200)
  })

  it('només es treu si algú té un compte amb la propietat', async () => {
    expect((await e.mestre.fes('pin', { treu: true }, 'llac')).estat).toBe(409)
    const propietat = await e.persona('lluc', 'llac', 'propietat')
    expect((await propietat.fes('pin', { treu: true }, 'llac')).cos).toEqual({ pin: null })
    expect((await e.obre().llegeix('estat', 'llac')).cos).toMatchObject({
      pin: false,
      comptes: true,
    })
  })

  it('dos PIN alhora al mateix navegador', async () => {
    const a = (await e.mestre.fes('crea', { nom: 'A', adreca: 'casal-a', pin: true })).cos.pin
    const b = (await e.mestre.fes('crea', { nom: 'B', adreca: 'casal-b', pin: true })).cos.pin
    const qui = e.obre()
    await qui.fes('entra', { pin: a }, 'casal-a')
    await qui.fes('entra', { pin: b }, 'casal-b')
    for (const adreca of ['casal-a', 'casal-b'])
      expect((await qui.llegeix('estat', adreca)).cos.sessio.rol).toBe('administracio')
    const galeta = qui.galetes.get(
      '__Host-utils_pin_' +
        (await e.consulta("SELECT id FROM base.instancies WHERE adreca = 'casal-a'"))[0].id,
    )
    await qui.fes('surt')
    expect(qui.galetes.size).toBe(0)
    // La sessió és tancada al servidor, no només esborrada del navegador
    qui.galetes.set('__Host-utils_pin_1', galeta!)
    expect(
      (
        await e.consulta(
          'SELECT 1 FROM base.sessions WHERE instancia_id IS NOT NULL AND caduca > now()',
        )
      ).length,
    ).toBe(1)
  })
})

describe("el límit d'intents", () => {
  it("atura després de deu, encara que després s'encerti", async () => {
    const { cos } = await e.mestre.fes('crea', { nom: 'Cim', adreca: 'cim', pin: true })
    const qui = e.obre()
    for (let i = 0; i < 9; i++) {
      expect((await qui.fes('entra', { pin: 'dolent' }, 'cim')).estat).toBe(401)
      if (i === 4) expect((await qui.fes('entra', { pin: cos.pin }, 'cim')).estat).toBe(200)
    }
    expect((await qui.fes('entra', { pin: 'dolent' }, 'cim')).estat).toBe(401)
    expect((await qui.fes('entra', { pin: cos.pin }, 'cim')).estat).toBe(429)
    // Els altres casals no hi tenen res a veure
    expect((await qui.fes('entra', { pin: 'dolent' }, 'mar')).estat).toBe(401)
  })

  it('també amb un compte que no existeix', async () => {
    const qui = e.obre()
    const estats = []
    for (let i = 0; i < 11; i++)
      estats.push((await qui.fes('entra', { usuari: 'fantasma', contrasenya: 'x' })).estat)
    expect(estats).toEqual([...Array(10).fill(401), 429])
  })
})

describe('les migracions', () => {
  it('es poden tornar a passar, i no toquen el PIN mestre', async () => {
    await e.migraUnAltreCop()
    expect((await e.obre().fes('entra', { pin: PIN_MESTRE })).estat).toBe(200)
  })
  it('sense PIN_MESTRE, ho diu en lloc de deixar entrar', async () => {
    const { consulta } = await bdNova('')
    expect(await consulta('SELECT * FROM base.mestre')).toEqual([])
  })
  it("s'esborra per sempre només si està arxivada i se n'escriu l'adreça", async () => {
    await e.mestre.fes('crea', { nom: 'Fang', adreca: 'fang', pin: true })
    await e.mestre.fes('crea', { nom: 'Sorra', adreca: 'sorra', pin: true })
    await e.persona('fina', 'fang', 'propietat')
    const dos = await e.persona('dora', 'fang', 'administracio')
    const { cos } = await e.mestre.fes('convida', { nom: 'dora', rol: 'administracio' }, 'sorra')
    await dos.fes('accepta', { token: cos.convit })

    const esborra = async (adreca?: string) =>
      (await e.mestre.fes('esborra', { adreca }, 'fang')).estat
    expect(await esborra('fang')).toBe(409)
    await e.mestre.fes('arxiva', { arxivada: true }, 'fang')
    expect(await esborra()).toBe(400)
    expect(await esborra('sorra')).toBe(400)
    expect(await esborra('fang')).toBe(200)

    expect((await e.mestre.llegeix('estat', 'fang')).estat).toBe(404)
    // El compte de qui no entrava enlloc més se'n va; el de qui entra a un altre lloc, no
    expect(await e.idDe('fina')).toBeUndefined()
    expect((await dos.llegeix('les-meves')).cos.instancies).toHaveLength(1)
    // L'adreça torna a estar lliure
    expect((await e.mestre.fes('crea', { nom: 'Fang', adreca: 'fang', pin: true })).estat).toBe(200)
  })
})
