import { beforeAll, describe, expect, it } from 'vitest'
import { PIN_MESTRE } from './bd'
import { CONTRASENYA, eina } from './preparat'

let e: Awaited<ReturnType<typeof eina>>
beforeAll(async () => {
  e = await eina()
  for (const adreca of ['mar', 'bosc'])
    await e.mestre.fes('crea', { nom: adreca, adreca, pin: true })
})

describe('els convits', () => {
  it('fan un compte, un sol cop', async () => {
    const { cos } = await e.mestre.fes('convida', { nom: 'Maria', rol: 'propietat' }, 'mar')
    const qui = e.obre()
    expect((await qui.fes('mira-convit', { token: cos.convit })).cos).toEqual({
      tipus: 'acces',
      rol: 'propietat',
      nom: 'Maria',
      usuari: null,
      instancia: 'mar',
      jo: null,
    })
    const dades = { token: cos.convit, nom: 'Maria', usuari: 'Maria', contrasenya: CONTRASENYA }
    expect((await qui.fes('accepta', { ...dades, contrasenya: 'curta' })).estat).toBe(400)
    expect((await qui.fes('accepta', { ...dades, usuari: 'amb espai' })).estat).toBe(400)
    expect((await qui.fes('accepta', dades)).cos).toEqual({ desti: '/mar/admin' })
    expect((await qui.llegeix('estat', 'mar')).cos.sessio).toEqual({
      qui: 'Maria',
      rol: 'propietat',
      persona: { nom: 'Maria', usuari: 'maria' },
    })
    expect((await e.obre().fes('accepta', { ...dades, usuari: 'altra' })).estat).toBe(410)
    expect((await e.obre().fes('entra', { usuari: 'MARIA', contrasenya: CONTRASENYA })).estat).toBe(
      200,
    )
  })

  it("si l'usuari ja hi és, l'enllaç no es gasta", async () => {
    const { cos } = await e.mestre.fes('convida', { nom: 'M', rol: 'administracio' }, 'mar')
    const dades = { token: cos.convit, nom: 'M', contrasenya: CONTRASENYA }
    expect((await e.obre().fes('accepta', { ...dades, usuari: 'maria' })).estat).toBe(409)
    expect((await e.obre().fes('accepta', { ...dades, usuari: 'marta' })).estat).toBe(200)
  })

  it('qui ja té compte hi afegeix un altre lloc', async () => {
    const { cos } = await e.mestre.fes('convida', { nom: 'Maria', rol: 'moderacio' }, 'bosc')
    expect((await e.obre().fes('accepta', { token: cos.convit })).estat).toBe(401)
    const maria = e.obre()
    await maria.fes('entra', { usuari: 'maria', contrasenya: CONTRASENYA })
    expect((await maria.fes('accepta', { token: cos.convit })).cos).toEqual({
      desti: '/bosc/admin',
    })
    expect((await maria.llegeix('estat', 'bosc')).cos.sessio.rol).toBe('moderacio')
    expect((await maria.llegeix('estat', 'mar')).cos.sessio.rol).toBe('propietat')
  })

  it("un convit per a algú altre no canvia el rol de qui l'ha fet", async () => {
    const maria = e.obre()
    await maria.fes('entra', { usuari: 'maria', contrasenya: CONTRASENYA })
    const { cos } = await maria.fes('convida', { nom: 'Jan', rol: 'moderacio' }, 'mar')
    expect((await maria.fes('accepta', { token: cos.convit })).estat).toBe(409)
    expect((await maria.llegeix('estat', 'mar')).cos.sessio.rol).toBe('propietat')
    expect((await e.obre().fes('mira-convit', { token: cos.convit })).estat).toBe(200)
  })

  it('caduquen i es poden anul·lar', async () => {
    const { cos } = await e.mestre.fes('convida', { nom: 'Tard', rol: 'administracio' }, 'mar')
    await e.consulta(
      "UPDATE base.convits SET caduca = now() - interval '1 minute' WHERE nom = 'Tard'",
    )
    expect((await e.obre().fes('mira-convit', { token: cos.convit })).estat).toBe(410)
    const altre = await e.mestre.fes('convida', { nom: 'No', rol: 'administracio' }, 'mar')
    const { convits } = (await e.mestre.llegeix('acces', 'mar')).cos
    expect(JSON.stringify(convits)).not.toContain(altre.cos.convit)
    const { id } = convits.find((convit: { nom: string }) => convit.nom === 'No')
    // Des d'un altre casal no es pot anul·lar
    await e.mestre.fes('anulla-convit', { id }, 'bosc')
    expect((await e.obre().fes('mira-convit', { token: altre.cos.convit })).estat).toBe(200)
    await e.mestre.fes('anulla-convit', { id }, 'mar')
    expect((await e.obre().fes('mira-convit', { token: altre.cos.convit })).estat).toBe(410)
  })
})

describe('treure i canviar', () => {
  it("treure algú té efecte a l'instant i esborra el compte que no fa servir enlloc més", async () => {
    const jan = await e.persona('jan', 'mar', 'administracio')
    await e.mestre.fes('treu', { persona: await e.idDe('jan') }, 'mar')
    expect((await jan.llegeix('estat', 'mar')).cos.sessio).toBeNull()
    expect(await e.idDe('jan')).toBeUndefined()

    await e.mestre.fes('treu', { persona: await e.idDe('maria') }, 'bosc')
    expect(await e.idDe('maria')).toBeDefined()
  })

  it('els enllaços que havia fet deixen de valdre', async () => {
    const olga = await e.persona('olga', 'mar', 'propietat')
    const treta = await olga.fes('convida', { nom: 'Jo mateixa', rol: 'propietat' }, 'mar')
    await e.mestre.fes('treu', { persona: await e.idDe('olga') }, 'mar')
    expect((await e.obre().fes('mira-convit', { token: treta.cos.convit })).estat).toBe(410)

    // També si el compte es queda, perquè entra a un altre casal
    const ona = await e.persona('ona', 'mar', 'propietat')
    const alBosc = await e.mestre.fes('convida', { nom: 'Ona', rol: 'moderacio' }, 'bosc')
    await ona.fes('accepta', { token: alBosc.cos.convit })
    const guardada = await ona.fes('convida', { nom: 'Jo', rol: 'propietat' }, 'mar')
    await e.mestre.fes('treu', { persona: await e.idDe('ona') }, 'mar')
    expect(await e.idDe('ona')).toBeDefined()
    expect((await e.obre().fes('mira-convit', { token: guardada.cos.convit })).estat).toBe(410)

    const pol = await e.persona('pol', 'mar', 'propietat')
    const abans = await pol.fes('convida', { nom: 'X', rol: 'propietat' }, 'mar')
    await e.mestre.fes('canvia-rol', { persona: await e.idDe('pol'), rol: 'moderacio' }, 'mar')
    expect((await e.obre().fes('mira-convit', { token: abans.cos.convit })).estat).toBe(410)
    expect((await pol.llegeix('acces', 'mar')).estat).toBe(403)
  })

  it("l'última persona amb la propietat no es pot treure ella mateixa", async () => {
    const sol = await e.persona('sol', 'bosc', 'propietat')
    const persona = await e.idDe('sol')
    expect((await sol.fes('treu', { persona }, 'bosc')).estat).toBe(409)
    expect((await sol.fes('canvia-rol', { persona, rol: 'moderacio' }, 'bosc')).estat).toBe(409)
    await e.persona('dos', 'bosc', 'propietat')
    expect((await sol.fes('treu', { persona }, 'bosc')).estat).toBe(200)
  })

  it('ningú no toca gent que no és del seu casal', async () => {
    const dos = e.obre()
    await dos.fes('entra', { usuari: 'dos', contrasenya: CONTRASENYA })
    const persona = await e.idDe('marta')
    for (const accio of ['treu', 'canvia-rol', 'contrasenya'])
      expect((await dos.fes(accio, { persona, rol: 'moderacio' }, 'bosc')).estat, accio).toBe(404)
  })
})

describe('la contrasenya oblidada', () => {
  it('es refà amb un enllaç, i tanca les sessions que hi hagués', async () => {
    const maria = e.obre()
    await maria.fes('entra', { usuari: 'maria', contrasenya: CONTRASENYA })
    const marta = e.obre()
    await marta.fes('entra', { usuari: 'marta', contrasenya: CONTRASENYA })
    const { cos } = await maria.fes('contrasenya', { persona: await e.idDe('marta') }, 'mar')
    const nou = e.obre()
    expect((await nou.fes('mira-convit', { token: cos.convit })).cos).toMatchObject({
      tipus: 'contrasenya',
      usuari: 'marta',
    })
    const dades = { token: cos.convit, contrasenya: 'una-altra-de-llarga' }
    expect((await nou.fes('accepta', dades)).cos).toEqual({ desti: '/mar/admin' })
    expect((await marta.llegeix('estat', 'mar')).cos.sessio).toBeNull()
    expect((await e.obre().fes('entra', { usuari: 'marta', contrasenya: CONTRASENYA })).estat).toBe(
      401,
    )
    expect((await e.obre().fes('accepta', dades)).estat).toBe(410)
  })

  it("la propietat d'un casal no la pot fer servir per entrar a un altre", async () => {
    const maria = e.obre()
    await maria.fes('entra', { usuari: 'maria', contrasenya: CONTRASENYA })
    const nil = await e.persona('nil', 'mar', 'administracio')
    const persona = await e.idDe('nil')
    // Fa l'enllaç quan el Nil només és al seu casal, i se'l guarda
    const guardat = await maria.fes('contrasenya', { persona }, 'mar')
    expect(guardat.estat).toBe(200)
    const { cos } = await e.mestre.fes('convida', { nom: 'Nil', rol: 'propietat' }, 'bosc')
    await nil.fes('accepta', { token: cos.convit })
    expect(
      (await e.obre().fes('accepta', { token: guardat.cos.convit, contrasenya: 'robada-robada' }))
        .estat,
    ).toBe(410)
    expect((await maria.fes('contrasenya', { persona }, 'mar')).estat).toBe(403)
    expect((await e.mestre.fes('contrasenya', { persona }, 'mar')).estat).toBe(200)
  })

  it('ni per fer-se passar per un compte mestre', async () => {
    const maria = e.obre()
    await maria.fes('entra', { usuari: 'maria', contrasenya: CONTRASENYA })
    const mestra = await e.persona('mestra', 'mar', 'moderacio')
    const persona = await e.idDe('mestra')
    const guardat = await maria.fes('contrasenya', { persona }, 'mar')
    const { cos } = await e.mestre.fes('convida-mestre', { nom: 'Mestra' })
    expect((await mestra.fes('accepta', { token: cos.convit })).cos).toEqual({ desti: '/gestio' })
    expect((await mestra.llegeix('instancies')).estat).toBe(200)
    expect(
      (await e.obre().fes('accepta', { token: guardat.cos.convit, contrasenya: 'robada-robada' }))
        .estat,
    ).toBe(410)
    expect((await maria.fes('contrasenya', { persona }, 'mar')).estat).toBe(403)
  })

  it("cadascú pot canviar la seva si sap la d'ara", async () => {
    const aqui = await e.persona('txell', 'mar', 'moderacio')
    const alla = e.obre()
    await alla.fes('entra', { usuari: 'txell', contrasenya: CONTRASENYA })
    expect(
      (await aqui.fes('la-meva-contrasenya', { ara: 'no', nova: 'nova-i-llarga' })).estat,
    ).toBe(400)
    expect(
      (await aqui.fes('la-meva-contrasenya', { ara: CONTRASENYA, nova: 'nova-i-llarga' })).estat,
    ).toBe(200)
    expect((await aqui.llegeix('estat', 'mar')).cos.sessio.rol).toBe('moderacio')
    expect((await alla.llegeix('estat', 'mar')).cos.sessio).toBeNull()
  })
})

describe('els mestres', () => {
  it("un compte mestre es pot treure, i si no té res més s'esborra", async () => {
    const { cos } = await e.mestre.fes('convida-mestre', { nom: 'Pau' })
    const pau = e.obre()
    await pau.fes('accepta', {
      token: cos.convit,
      nom: 'Pau',
      usuari: 'pau',
      contrasenya: CONTRASENYA,
    })
    expect((await pau.llegeix('acces', 'bosc')).estat).toBe(200)
    const deixat = await pau.fes('convida', { nom: 'X', rol: 'propietat' }, 'bosc')
    await e.mestre.fes('treu-mestre', { persona: await e.idDe('pau') })
    expect((await pau.llegeix('instancies')).estat).toBe(401)
    expect(await e.idDe('pau')).toBeUndefined()
    expect((await e.obre().fes('mira-convit', { token: deixat.cos.convit })).estat).toBe(410)
    // La mestra també és en un casal: hi continua, sense manar a tot arreu
    await e.mestre.fes('treu-mestre', { persona: await e.idDe('mestra') })
    expect(
      (await e.consulta("SELECT mestre FROM base.persones WHERE usuari = 'mestra'"))[0].mestre,
    ).toBe(false)
  })

  it("el PIN mestre nou tanca les altres sessions, i no pot ser el d'un casal", async () => {
    const altra = e.obre()
    await altra.fes('entra', { pin: PIN_MESTRE })
    const { cos } = await e.mestre.fes('pin', {}, 'mar')
    expect((await e.mestre.fes('pin-mestre', { pin: cos.pin })).cos.error).toContain(
      "PIN d'un casal",
    )
    expect((await e.mestre.fes('pin-mestre', { pin: 'curt' })).estat).toBe(400)
    expect((await e.mestre.fes('pin-mestre', { pin: 'un-de-nou-de-trinca' })).estat).toBe(200)
    expect((await altra.llegeix('instancies')).estat).toBe(401)
    expect((await e.mestre.llegeix('instancies')).estat).toBe(200)
  })
})

it('el registre diu qui ha fet què', async () => {
  const maria = e.obre()
  await maria.fes('entra', { usuari: 'maria', contrasenya: CONTRASENYA })
  await maria.fes('convida', { nom: 'Roc', rol: 'moderacio' }, 'mar')
  const { registre } = (await maria.llegeix('registre', 'mar')).cos
  expect(registre[0]).toMatchObject({ qui: 'Maria', que: 'ha convidat Roc (moderació)' })
  expect(registre.at(-1)).toMatchObject({ qui: 'PIN mestre', que: 'ha creat el casal' })
})
