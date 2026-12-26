import { base } from '../base.js'
import { consulta } from '../bd.js'

const de = (request: Request) => new URL(request.url).searchParams.get('instancia') ?? ''
const falla = (estat: number, error: string) => Response.json({ error }, { status: estat })

/** El veu tothom. */
export async function GET(request: Request) {
  const instancia = await base.visible(request, de(request))
  if (instancia instanceof Response) return instancia
  const [cartell] = await consulta('SELECT text, obert FROM cartells WHERE instancia_id = $1', [
    instancia.id,
  ])
  return Response.json(
    { nom: instancia.nom, ...cartell },
    { headers: { 'cache-control': 'no-store' } },
  )
}

/** El text el canvia qui administra; obrir i tancar, també qui modera. */
export async function POST(request: Request) {
  const cos = await request.json().catch(() => ({}))
  const canviaText = typeof cos.text === 'string'
  const acces = await base.exigeix(request, de(request), canviaText ? 'administracio' : 'moderacio')
  if (acces instanceof Response) return acces

  if (canviaText) {
    const text = cos.text.trim().slice(0, 200)
    if (!text) return falla(400, 'Falta el text.')
    await consulta('UPDATE cartells SET text = $2 WHERE instancia_id = $1', [
      acces.instancia.id,
      text,
    ])
    await base.apunta(acces, `ha canviat el cartell a «${text}»`)
  } else {
    await consulta('UPDATE cartells SET obert = $2 WHERE instancia_id = $1', [
      acces.instancia.id,
      cos.obert === true,
    ])
    await base.apunta(acces, cos.obert === true ? 'ha obert el cartell' : 'ha tancat el cartell')
  }
  return Response.json({})
}
