import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'

const LLARGADA = 32

const deriva = (secret: string, sal: Buffer) =>
  new Promise<Buffer>((be, malament) =>
    scrypt(secret, sal, LLARGADA, (error, clau) => (error ? malament(error) : be(clau))),
  )

/** Per als PIN i les contrasenyes. També el fa servir scripts/, i no pot importar res nostre. */
export async function xifra(secret: string): Promise<string> {
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${(await deriva(secret, sal)).toString('hex')}`
}

/** Sense res desat, triga igual: el temps no ha de dir si un compte existeix. */
export async function coincideix(secret: string, desat: string | null | undefined) {
  const [sal, clau] = (desat ?? '').split(':')
  if (!sal || !clau) {
    await deriva(secret, Buffer.alloc(16))
    return false
  }
  return timingSafeEqual(await deriva(secret, Buffer.from(sal, 'hex')), Buffer.from(clau, 'hex'))
}

/** El PIN d'una instància surt a l'atzar: així ningú no n'ha de pensar cap de bo. */
export const pinNou = () => String(randomInt(1e8)).padStart(8, '0')

/** Per a sessions i enllaços. És llarg i a l'atzar, i per desar-lo n'hi ha prou amb l'empremta. */
export const tokenNou = () => randomBytes(32).toString('base64url')
export const empremta = (token: string) => createHash('sha256').update(token).digest('hex')
