import { existsSync } from 'node:fs'
import { loadEnv, type Plugin } from 'vite'

/** En desenvolupament, fa anar les funcions d'`api/` com ho farà Vercel. */
export function apiLocal(): Plugin {
  return {
    name: 'api-local',
    apply: 'serve',
    configureServer(servidor) {
      const arrel = servidor.config.root
      for (const [clau, valor] of Object.entries(loadEnv('development', arrel, '')))
        process.env[clau] ??= valor

      servidor.middlewares.use('/api', async (req, res) => {
        const url = new URL(`/api${req.url}`, `http://${req.headers.host}`)
        const fitxer = `${url.pathname}.ts`
        const respon = (estat: number, text: string) => {
          res.writeHead(estat, { 'content-type': 'text/plain; charset=utf-8' })
          res.end(text)
        }
        if (!/^\/api(\/[a-z0-9-]+)+\.ts$/.test(fitxer) || !existsSync(arrel + fitxer))
          return respon(404, 'No existeix.')

        try {
          const metode = (await servidor.ssrLoadModule(fitxer))[req.method ?? 'GET']
          if (!metode) return respon(405, 'Mètode no permès.')
          const trossos: Buffer[] = []
          for await (const tros of req) trossos.push(tros as Buffer)
          const resposta: Response = await metode(
            new Request(url, {
              method: req.method,
              headers: Object.entries(req.headers).map(([clau, valor]): [string, string] => [
                clau,
                String(valor),
              ]),
              body: trossos.length ? Buffer.concat(trossos) : undefined,
            }),
          )
          for (const [clau, valor] of resposta.headers)
            if (clau !== 'set-cookie') res.setHeader(clau, valor)
          // N'hi pot haver més d'una, i juntes en una capçalera no valen
          res.setHeader('set-cookie', resposta.headers.getSetCookie())
          res.writeHead(resposta.status)
          res.end(Buffer.from(await resposta.arrayBuffer()))
        } catch (error) {
          console.error(error)
          respon(500, 'Error a la funció. Mira la consola.')
        }
      })
    },
  }
}
