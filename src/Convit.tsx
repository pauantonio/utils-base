import { Avis, Boto, Camp } from '@utils/estil'
import { useEffect, useEffectEvent, useState, type FormEvent } from 'react'
import {
  MAX_NOM,
  MIN_CONTRASENYA,
  NOM_ROL,
  paraules,
  type Definicio,
  type Rol,
} from '../comu/definicio'
import { fes, useEnviament, type ErrorDeBase } from './crida'
import { Entrada } from './Entrada'
import { Accio, CampNova, Carregant, Pagina, UsuariPerAlGestor } from './peces'

interface Dades {
  tipus: 'acces' | 'mestre' | 'contrasenya'
  rol: Rol | null
  nom: string
  usuari: string | null
  instancia: string | null
  /** El compte que ja hi ha entrat en aquest navegador */
  jo: { nom: string; usuari: string } | null
}

/**
 * /convit#token. El token va darrere del coixinet perquè el navegador no l'envia en demanar
 * la pàgina: així no queda escrit als registres de cap servidor.
 */
export function Convit({ definicio, eina }: { definicio: Definicio; eina: string }) {
  const p = paraules(definicio)
  const [token] = useState(() => window.location.hash.slice(1))
  const [dades, setDades] = useState<Dades>()
  const [problema, setProblema] = useState<ErrorDeBase>()
  const [manera, setManera] = useState<'nou' | 'entra' | null>(null)
  const [nom, setNom] = useState('')
  const [usuari, setUsuari] = useState('')
  const [contrasenya, setContrasenya] = useState('')
  const { enviant, error, setError, envia } = useEnviament()

  const mira = () =>
    fes<Dades>('mira-convit', { token }).then((noves) => {
      setDades(noves)
      setNom(noves.nom)
      setManera(null)
    }, setProblema)
  const enObrir = useEffectEvent(mira)
  useEffect(() => {
    void enObrir()
    const canvia = () => window.location.reload()
    window.addEventListener('hashchange', canvia)
    return () => window.removeEventListener('hashchange', canvia)
  }, [])

  if (problema)
    return (
      <Pagina
        titol={problema.estat === 410 ? 'Aquest enllaç ja no val' : 'No ha anat bé'}
        eina={eina}
      >
        <div className="ub-cos">
          <p>{problema.message}</p>
          {problema.estat !== 410 && (
            <Boto onClick={() => window.location.reload()}>Torna-ho a provar</Boto>
          )}
        </div>
      </Pagina>
    )
  if (!dades) return <Carregant />

  const accepta = (cos: object) =>
    envia(async () => {
      const { desti } = await fes<{ desti: string }>('accepta', { token, ...cos })
      window.location.replace(desti)
    })
  const tria = (nova: typeof manera) => {
    setError('')
    setManera(nova)
  }

  const campContrasenya = (
    <CampNova
      etiqueta={dades.tipus === 'contrasenya' ? 'Contrasenya nova' : 'Contrasenya'}
      minim={MIN_CONTRASENYA}
      valor={contrasenya}
      canvia={setContrasenya}
    />
  )

  if (dades.tipus === 'contrasenya')
    return (
      <Pagina titol="Tria una contrasenya nova" eina={eina}>
        <div className="ub-cos">
          <p>
            És per al compte de {dades.nom}. El nom d'usuari és <strong>{dades.usuari}</strong>.
          </p>
          <form
            className="ub-formulari"
            onSubmit={(e) => {
              e.preventDefault()
              void accepta({ contrasenya })
            }}
          >
            <UsuariPerAlGestor usuari={dades.usuari ?? ''} />
            {campContrasenya}
            {error && <Avis error>{error}</Avis>}
            <Boto type="submit" disabled={enviant}>
              Desa-la i entra
            </Boto>
          </form>
        </div>
      </Pagina>
    )

  const actual = manera ?? (dades.jo ? 'jo' : 'nou')
  const crea = (esdeveniment: FormEvent) => {
    esdeveniment.preventDefault()
    void accepta({ nom, usuari, contrasenya })
  }

  return (
    <Pagina titol={dades.instancia ?? `Gestió de ${p.tots}`} eina={eina}>
      <div className="ub-cos">
        <p>
          Hola, {dades.nom}. T'han donat accés a{' '}
          {dades.tipus === 'mestre'
            ? `la gestió de ${p.tots}.`
            : `${p.aquest}, amb el rol: ${NOM_ROL[dades.rol!].toLowerCase()}.`}
        </p>

        {actual === 'jo' && dades.jo && (
          <>
            <p>
              Ja has entrat amb el compte de <strong>{dades.jo.nom}</strong> ({dades.jo.usuari}).
            </p>
            {error && <Avis error>{error}</Avis>}
            <div className="ub-botons">
              <Boto onClick={() => void accepta({})} disabled={enviant}>
                Fes servir aquest compte
              </Boto>
              <Accio onClick={() => tria('nou')}>Fes-ne un de nou</Accio>
            </div>
          </>
        )}

        {actual === 'nou' && (
          <form className="ub-formulari" onSubmit={crea}>
            <Camp etiqueta="El teu nom" ajuda="El veurà la resta de gent que hi entra">
              {(camp) => (
                <input
                  {...camp}
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  maxLength={MAX_NOM}
                  required
                  autoComplete="name"
                />
              )}
            </Camp>
            <Camp etiqueta="Nom d'usuari" ajuda="Per entrar. Sense accents ni espais">
              {(camp) => (
                <input
                  {...camp}
                  value={usuari}
                  onChange={(e) => setUsuari(e.target.value)}
                  minLength={3}
                  maxLength={30}
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              )}
            </Camp>
            {campContrasenya}
            {error && <Avis error>{error}</Avis>}
            <Boto type="submit" disabled={enviant}>
              Fes el compte
            </Boto>
            <Accio onClick={() => tria(dades.jo ? null : 'entra')}>Ja en tinc un</Accio>
          </form>
        )}

        {actual === 'entra' && (
          <>
            <p>Entra amb el teu compte, i hi afegirem aquest accés.</p>
            <Entrada pin={false} comptes etiquetaPin="" fet={mira} />
            <Accio onClick={() => tria('nou')}>No en tinc cap</Accio>
          </>
        )}
      </div>
    </Pagina>
  )
}
