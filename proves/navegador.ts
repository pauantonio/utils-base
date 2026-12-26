import type { creaBase } from '../servidor/index'

const WEB = 'https://prova.utils.cat'

/** Fa peticions com un navegador: guarda les galetes i diu d'on ve. */
export function navegador(base: Pick<ReturnType<typeof creaBase>, 'GET' | 'POST'>) {
  const galetes = new Map<string, string>()

  const peticio = (metode: string, cami: string, cos?: unknown, origen: string | null = WEB) =>
    new Request(WEB + cami, {
      method: metode,
      headers: {
        host: new URL(WEB).host,
        cookie: [...galetes].map((una) => una.join('=')).join('; '),
        ...(origen && { origin: origen }),
      },
      body: metode === 'POST' ? JSON.stringify(cos ?? {}) : undefined,
    })

  async function envia(request: Request) {
    const resposta = await base[request.method as 'GET' | 'POST'](request)
    for (const una of resposta.headers.getSetCookie()) {
      const [parella, ...atributs] = una.split('; ')
      const [nom, valor] = parella.split('=')
      if (atributs.includes('Max-Age=0')) galetes.delete(nom)
      else galetes.set(nom, valor)
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { estat: resposta.status, cos: (await resposta.json()) as any, resposta }
  }

  const cami = (accio: string, instancia?: string) =>
    `/api/base?accio=${accio}${instancia === undefined ? '' : `&instancia=${instancia}`}`

  return {
    galetes,
    peticio,
    envia,
    llegeix: (accio: string, instancia?: string) => envia(peticio('GET', cami(accio, instancia))),
    fes: (accio: string, cos?: unknown, instancia?: string) =>
      envia(peticio('POST', cami(accio, instancia), cos)),
  }
}
export type Navegador = ReturnType<typeof navegador>
