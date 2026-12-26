import { Boto, Camp } from '@utils/estil'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { MAX_NOM, NOM_ROL, paraules, rolsDe, type Definicio, type Rol } from '../comu/definicio'
import { fes, useDades, useEnviament } from './crida'
import {
  Accio,
  Carregant,
  Confirma,
  Dialeg,
  EnllacNou,
  NoArriba,
  PinNou,
  useNota,
  quan,
} from './peces'

interface Persona {
  id: number
  nom: string
  usuari: string
  rol: Rol
  jo: boolean | null
  /** Si se li pot fer un enllaç de contrasenya des d'aquí */
  contrasenya: boolean
}
interface Convit {
  id: number
  tipus: 'acces' | 'contrasenya'
  nom: string
  rol: Rol | null
  caduca: string
}
interface Dades {
  pin: boolean
  persones: Persona[]
  convits: Convit[]
}

type Obert =
  | { que: 'convida' | 'pin' | 'treu-pin' }
  | { que: 'rol' | 'contrasenya' | 'treu'; persona: Persona }
  | null

const queFa = (rol: Rol, { moderacio }: Definicio) =>
  ({
    propietat: 'Ho pot fer tot, també decidir qui hi entra.',
    administracio: 'Ho pot canviar tot, però no decideix qui hi entra.',
    moderacio: moderacio ?? '',
  })[rol]

function TriaRol({
  definicio,
  valor,
  canvia,
}: {
  definicio: Definicio
  valor: Rol
  canvia: (rol: Rol) => void
}) {
  const nom = useId()
  return (
    <fieldset className="ub-tria">
      <legend>Què hi podrà fer</legend>
      {rolsDe(definicio).map((rol) => (
        <label key={rol}>
          <input type="radio" name={nom} checked={rol === valor} onChange={() => canvia(rol)} />
          <span>
            <strong>{NOM_ROL[rol]}</strong>
            <span className="ub-detall">{queFa(rol, definicio)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

/** «Qui hi entra»: el PIN, la gent amb compte i els enllaços que encara no s'han fet servir */
export function Acces({ definicio, instancia }: { definicio: Definicio; instancia: string }) {
  const p = paraules(definicio)
  const { dades, error, recarrega } = useDades<Dades>('acces', instancia)
  const [obert, setObert] = useState<Obert>(null)
  const { nota, anota } = useNota()
  const [nom, setNom] = useState('')
  const [rol, setRol] = useState<Rol>('administracio')
  const enviament = useEnviament()
  const formulari = useId()

  if (!dades) return error ? <NoArriba missatge={error.message} /> : <Carregant />

  const obre = (nou: Obert) => {
    enviament.setError('')
    if (nou?.que === 'convida') {
      setNom('')
      setRol('administracio')
    }
    if (nou?.que === 'rol') setRol(nou.persona.rol)
    setObert(nou)
  }
  const tanca = () => obre(null)

  /** Fa l'acció, tanca el diàleg i explica què ha passat */
  const envia = <T,>(accio: string, cos: unknown, explica: (dades: T) => ReactNode) =>
    enviament.envia(async () => {
      const resposta = await fes<T>(accio, cos, instancia)
      tanca()
      anota(explica(resposta))
      await recarrega()
    })

  const convida = (esdeveniment: FormEvent) => {
    esdeveniment.preventDefault()
    void envia<{ convit: string }>('convida', { nom, rol }, ({ convit }) => (
      <EnllacNou convit={convit} nom={nom.trim()} />
    ))
  }

  const comu = { enviant: enviament.enviant, error: enviament.error, tanca }

  return (
    <div className="ub-cos">
      {nota}

      <h2>Gent amb compte</h2>
      <p className="ub-detall">
        Cadascú hi entra amb el seu nom, i al registre hi queda què ha fet. Qui convides tria la
        contrasenya amb un enllaç, sense correu.
      </p>
      {dades.persones.length > 0 && (
        <ul className="ut-llista">
          {dades.persones.map((persona) => (
            <li key={persona.id}>
              <div>
                <h3>
                  {persona.nom}
                  {persona.jo && ' (tu)'}
                </h3>
                <p className="ub-detall">
                  {NOM_ROL[persona.rol]} · {persona.usuari}
                </p>
                <div className="ub-enllacos">
                  <Accio onClick={() => obre({ que: 'rol', persona })}>Canvia el rol</Accio>
                  {persona.contrasenya && !persona.jo && (
                    <Accio onClick={() => obre({ que: 'contrasenya', persona })}>
                      Contrasenya oblidada
                    </Accio>
                  )}
                  <Accio onClick={() => obre({ que: 'treu', persona })}>Treu l'accés</Accio>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Boto onClick={() => obre({ que: 'convida' })}>Convida algú</Boto>

      {dades.convits.length > 0 && (
        <>
          <h2>Enllaços per fer servir</h2>
          <ul className="ut-llista">
            {dades.convits.map((convit) => (
              <li key={convit.id}>
                <div>
                  <h3>{convit.nom}</h3>
                  <p className="ub-detall">
                    {convit.rol ? NOM_ROL[convit.rol] : 'Contrasenya nova'} · caduca el{' '}
                    {quan(convit.caduca)}
                  </p>
                  <div className="ub-enllacos">
                    <Accio
                      disabled={enviament.enviant}
                      onClick={() =>
                        void envia('anulla-convit', { id: convit.id }, () => (
                          <p>L'enllaç de {convit.nom} ja no val.</p>
                        ))
                      }
                    >
                      Anul·la'l
                    </Accio>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>PIN</h2>
      <p className="ub-detall">
        {dades.pin
          ? `Qui el té ho pot canviar tot, menys decidir qui hi entra. Al registre hi surt com a «PIN ${p.del}», sense nom.`
          : "Ara només s'hi entra amb un compte. Un PIN el pot compartir més d'una persona, però no se sap qui ha fet què."}
      </p>
      <div className="ub-botons">
        <Boto segon onClick={() => obre({ que: 'pin' })}>
          {dades.pin ? 'Fes un PIN nou' : 'Posa-hi un PIN'}
        </Boto>
        {dades.pin && <Accio onClick={() => obre({ que: 'treu-pin' })}>Treu el PIN</Accio>}
      </div>

      {obert?.que === 'convida' && (
        <Dialeg
          titol="Convida algú"
          tanca={tanca}
          accions={
            <>
              <Boto segon onClick={tanca}>
                Deixa-ho
              </Boto>
              <Boto type="submit" form={formulari} disabled={enviament.enviant}>
                Fes l'enllaç
              </Boto>
            </>
          }
        >
          <form id={formulari} className="ub-formulari" onSubmit={convida}>
            <Camp etiqueta="Nom" error={enviament.error || undefined}>
              {(camp) => (
                <input
                  {...camp}
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  maxLength={MAX_NOM}
                  required
                  autoFocus
                  autoComplete="off"
                />
              )}
            </Camp>
            <TriaRol definicio={definicio} valor={rol} canvia={setRol} />
          </form>
        </Dialeg>
      )}
      {obert?.que === 'rol' && (
        <Confirma
          {...comu}
          titol={`El rol de ${obert.persona.nom}`}
          si="Canvia'l"
          confirma={() =>
            void envia('canvia-rol', { persona: obert.persona.id, rol }, () => (
              <p>
                {obert.persona.nom} ara té el rol: {NOM_ROL[rol].toLowerCase()}.
              </p>
            ))
          }
        >
          <TriaRol definicio={definicio} valor={rol} canvia={setRol} />
        </Confirma>
      )}
      {obert?.que === 'contrasenya' && (
        <Confirma
          {...comu}
          titol="Fem un enllaç?"
          si="Sí, fes-lo"
          confirma={() =>
            void envia<{ convit: string }>(
              'contrasenya',
              { persona: obert.persona.id },
              ({ convit }) => <EnllacNou convit={convit} nom={obert.persona.nom} />,
            )
          }
        >
          <p>
            Servirà perquè {obert.persona.nom} triï una contrasenya nova. La d'ara continuarà
            funcionant fins que l'obri.
          </p>
        </Confirma>
      )}
      {obert?.que === 'treu' && (
        <Confirma
          {...comu}
          titol={`Traiem ${obert.persona.nom}?`}
          si="Sí, treu l'accés"
          confirma={() =>
            void envia('treu', { persona: obert.persona.id }, () => (
              <p>{obert.persona.nom} ja no hi pot entrar.</p>
            ))
          }
        >
          <p>
            No hi podrà entrar a partir d'ara mateix.
            {dades.pin && ' Si sap el PIN, fes-ne un de nou després.'}
          </p>
        </Confirma>
      )}
      {obert?.que === 'pin' && (
        <Confirma
          {...comu}
          titol={dades.pin ? 'Fem un PIN nou?' : 'Hi posem un PIN?'}
          si={dades.pin ? 'Sí, un de nou' : "Sí, posa-l'hi"}
          confirma={() => void envia<{ pin: string }>('pin', {}, ({ pin }) => <PinNou pin={pin} />)}
        >
          <p>
            {dades.pin
              ? "El d'ara deixarà de funcionar, i qui hi hagi entrat haurà de tornar a fer-ho."
              : 'Qui el tingui ho podrà canviar tot, menys decidir qui hi entra.'}
          </p>
        </Confirma>
      )}
      {obert?.que === 'treu-pin' && (
        <Confirma
          {...comu}
          titol="Traiem el PIN?"
          si="Sí, treu-lo"
          confirma={() =>
            void envia('pin', { treu: true }, () => <p>Ara només s'hi entra amb un compte.</p>)
          }
        >
          <p>Només s'hi podrà entrar amb un compte. Qui hi hagi entrat amb el PIN en sortirà.</p>
        </Confirma>
      )}
    </div>
  )
}
