import { Boto, Camp } from '@utils/estil'
import { useState, type FormEvent } from 'react'
import { MIN_CONTRASENYA } from '../comu/definicio'
import { fes, useEnviament, type Sessio } from './crida'
import { CampNova, Nota, Seccio, UsuariPerAlGestor } from './peces'

/** Canviar la contrasenya pròpia */
export function Compte({ persona }: { persona: NonNullable<Sessio['persona']> }) {
  const [ara, setAra] = useState('')
  const [nova, setNova] = useState('')
  const [fet, setFet] = useState(false)
  const { enviant, error, envia } = useEnviament()

  const desa = (esdeveniment: FormEvent) => {
    esdeveniment.preventDefault()
    setFet(false)
    void envia(async () => {
      await fes('la-meva-contrasenya', { ara, nova })
      setAra('')
      setNova('')
      setFet(true)
    })
  }

  return (
    <Seccio
      titol="El teu compte"
      detall={
        <>
          {persona.nom}. El teu nom d'usuari és <strong>{persona.usuari}</strong>.
        </>
      }
    >
      {fet && (
        <Nota>
          <p>
            Contrasenya canviada. Si havies entrat en altres llocs, hi hauràs de tornar a entrar.
          </p>
        </Nota>
      )}
      {error && (
        <Nota error>
          <p>{error}</p>
        </Nota>
      )}
      <form className="ub-formulari" onSubmit={desa}>
        <UsuariPerAlGestor usuari={persona.usuari} />
        <Camp etiqueta="Contrasenya d'ara">
          {(camp) => (
            <input
              {...camp}
              type="password"
              value={ara}
              onChange={(e) => setAra(e.target.value)}
              required
              autoComplete="current-password"
            />
          )}
        </Camp>
        <CampNova
          etiqueta="Contrasenya nova"
          minim={MIN_CONTRASENYA}
          valor={nova}
          canvia={setNova}
        />
        <Boto segon type="submit" ocupat={enviant}>
          {enviant ? 'Canviant-la…' : 'Canvia-la'}
        </Boto>
      </form>
    </Seccio>
  )
}
