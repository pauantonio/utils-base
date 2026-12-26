import { Avis, Boto, Camp } from '@utils/estil'
import { useState, type FormEvent } from 'react'
import { fes, useEnviament } from './crida'
import { Accio } from './peces'

const DARRERA = 'utils-base-entrada'
function llegeixDarrera() {
  try {
    return localStorage.getItem(DARRERA)
  } catch {
    return null
  }
}
function desaDarrera(manera: string) {
  try {
    localStorage.setItem(DARRERA, manera)
  } catch {
    // Sense emmagatzematge, el proper cop surt la primera opció
  }
}

/** Demana el PIN o el compte. Si hi ha totes dues maneres, recorda la que s'ha fet servir. */
export function Entrada({
  instancia = null,
  pin,
  comptes,
  etiquetaPin,
  fet,
}: {
  instancia?: string | null
  pin: boolean
  comptes: boolean
  etiquetaPin: string
  fet: () => unknown
}) {
  const [manera, setManera] = useState(() =>
    comptes && (!pin || llegeixDarrera() === 'compte') ? 'compte' : 'pin',
  )
  const [valors, setValors] = useState({ pin: '', usuari: '', contrasenya: '' })
  const { enviant, error, setError, envia } = useEnviament()
  const ambPin = manera === 'pin'

  const canvia = (camp: keyof typeof valors) => (e: { target: { value: string } }) =>
    setValors((abans) => ({ ...abans, [camp]: e.target.value }))

  const entra = (esdeveniment: FormEvent) => {
    esdeveniment.preventDefault()
    const { pin: elPin, usuari, contrasenya } = valors
    void envia(async () => {
      await fes('entra', ambPin ? { pin: elPin } : { usuari, contrasenya }, instancia)
      desaDarrera(manera)
      await fet()
    })
  }

  return (
    <form className="ub-formulari" onSubmit={entra} key={manera}>
      {ambPin ? (
        <Camp etiqueta={etiquetaPin} error={error || undefined}>
          {(camp) => (
            <input
              {...camp}
              type="password"
              value={valors.pin}
              onChange={canvia('pin')}
              required
              autoFocus
              autoComplete="current-password"
            />
          )}
        </Camp>
      ) : (
        <>
          <Camp etiqueta="Nom d'usuari">
            {(camp) => (
              <input
                {...camp}
                value={valors.usuari}
                onChange={canvia('usuari')}
                required
                autoFocus
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
              />
            )}
          </Camp>
          <Camp etiqueta="Contrasenya">
            {(camp) => (
              <input
                {...camp}
                type="password"
                value={valors.contrasenya}
                onChange={canvia('contrasenya')}
                required
                autoComplete="current-password"
              />
            )}
          </Camp>
          {error && <Avis error>{error}</Avis>}
        </>
      )}
      <Boto type="submit" disabled={enviant}>
        {enviant ? 'Entrant…' : 'Entra'}
      </Boto>
      {pin && comptes && (
        <Accio
          onClick={() => {
            setError('')
            setManera(ambPin ? 'compte' : 'pin')
          }}
        >
          {ambPin ? 'Entra amb un compte' : 'Entra amb un PIN'}
        </Accio>
      )}
      {!ambPin && (
        <p className="ub-detall">
          Si no recordes la contrasenya, demana un enllaç nou a qui et va convidar.
        </p>
      )}
    </form>
  )
}
