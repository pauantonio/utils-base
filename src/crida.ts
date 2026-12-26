import { useCallback, useEffect, useState } from 'react'
import type { Rol } from '../comu/definicio'

export interface InstanciaVista {
  adreca: string
  nom: string
  arxivada: boolean
}
export interface Sessio {
  /** El nom de la persona, «PIN del casal» o «PIN mestre» */
  qui: string
  /** Buit si hi ha entrat, però en aquesta instància no hi té accés */
  rol: Rol | 'mestre' | null
  persona: { nom: string; usuari: string } | null
}
export interface Estat {
  instancia: InstanciaVista | null
  pin: boolean
  comptes: boolean
  sessio: Sessio | null
}

export class ErrorDeBase extends Error {
  estat: number
  constructor(estat: number, missatge: string) {
    super(missatge)
    this.estat = estat
  }
}

async function crida<T>(accio: string, instancia: string | null, cos?: unknown): Promise<T> {
  const cerca = new URLSearchParams({ accio, ...(instancia !== null && { instancia }) })
  const resposta = await fetch(`/api/base?${cerca}`, {
    method: cos === undefined ? 'GET' : 'POST',
    ...(cos !== undefined && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cos),
    }),
  }).catch(() => {
    throw new ErrorDeBase(0, 'No hi ha connexió. Torna-ho a provar.')
  })
  const dades = await resposta.json().catch(() => ({}))
  if (!resposta.ok)
    throw new ErrorDeBase(resposta.status, dades.error ?? 'No ha anat bé. Torna-ho a provar.')
  return dades
}

export const llegeix = <T>(accio: string, instancia: string | null = null) =>
  crida<T>(accio, instancia)
export const fes = <T = unknown>(
  accio: string,
  cos: unknown = {},
  instancia: string | null = null,
) => crida<T>(accio, instancia, cos)

/** Amb la sessió caducada, tornar a carregar porta a la pantalla d'entrar. */
export function missatgeDe(error: unknown) {
  if (error instanceof ErrorDeBase && error.estat === 401) window.location.reload()
  return error instanceof Error ? error.message : String(error)
}

/** Llegeix en obrir la pantalla i cada cop que es crida `recarrega`. */
export function useDades<T>(accio: string, instancia: string | null = null) {
  const [dades, setDades] = useState<T>()
  const [error, setError] = useState<ErrorDeBase>()
  const recarrega = useCallback(
    () =>
      llegeix<T>(accio, instancia).then(
        (noves) => {
          setDades(noves)
          setError(undefined)
        },
        (e: ErrorDeBase) => setError(e),
      ),
    [accio, instancia],
  )
  useEffect(() => {
    void recarrega()
  }, [recarrega])
  return { dades, error, recarrega }
}

/** Envia una cosa cada cop i en guarda l'error, per ensenyar-lo al formulari. */
export function useEnviament() {
  const [enviant, setEnviant] = useState(false)
  const [error, setError] = useState('')
  async function envia(feina: () => Promise<unknown>) {
    setEnviant(true)
    setError('')
    try {
      await feina()
    } catch (e) {
      // Un 401 en entrar vol dir que el PIN no és bo, no que la sessió hagi caducat
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setEnviant(false)
    }
  }
  return { enviant, error, setError, envia }
}
