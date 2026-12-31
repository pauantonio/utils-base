import { Boto, Camp, MenuOpcions, Opcio } from '@utils/estil'
import { useId, useRef, useState, type ReactNode } from 'react'
import { MAX_NOM, NOM_ROL, paraules, rolsDe, type Definicio, type Rol } from '../comu/definicio'
import { fes, useDades, useEnviament } from './crida'
import {
  Accio,
  Carregant,
  Confirma,
  EnllacNou,
  FullFormulari,
  NoArriba,
  PinNou,
  Seccio,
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
      <legend className="ut-apartat">Què hi podrà fer</legend>
      {rolsDe(definicio).map((rol) => (
        <label key={rol}>
          <input
            type="radio"
            className="ut-check"
            name={nom}
            checked={rol === valor}
            onChange={() => canvia(rol)}
          />
          <span>
            <span className="ut-fort">{NOM_ROL[rol]}</span>
            <span className="ut-detall">{queFa(rol, definicio)}</span>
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
  const primer = useRef<HTMLInputElement>(null)

  if (!dades)
    return error ? (
      <main className="ub-cos">
        <NoArriba missatge={error.message} />
      </main>
    ) : (
      <Carregant />
    )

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

  const comu = { enviant: enviament.enviant, error: enviament.error, tanca }

  return (
    <main className="ub-cos">
      {nota}

      <Seccio
        titol="Gent amb compte"
        detall="Cadascú hi entra amb el seu nom, i al registre hi queda què ha fet. Qui convides tria la contrasenya amb un enllaç, sense correu."
      >
        {dades.persones.length > 0 && (
          <ul className="ut-llista ut-llista--tancada">
            {dades.persones.map((persona) => (
              <li key={persona.id} className="ut-fila">
                <div className="ut-fila__text">
                  <span className="ut-fort">
                    {persona.nom}
                    {persona.jo && ' (tu)'}
                  </span>
                  <span className="ut-detall">
                    {NOM_ROL[persona.rol]} · {persona.usuari}
                  </span>
                </div>
                <MenuOpcions nom={`Opcions de ${persona.nom}`}>
                  <Opcio onClick={() => obre({ que: 'rol', persona })}>Canvia el rol</Opcio>
                  {persona.contrasenya && !persona.jo && (
                    <Opcio
                      detall="Si no la recorda"
                      onClick={() => obre({ que: 'contrasenya', persona })}
                    >
                      Refés la contrasenya
                    </Opcio>
                  )}
                  <Opcio perill onClick={() => obre({ que: 'treu', persona })}>
                    Treu l'accés
                  </Opcio>
                </MenuOpcions>
              </li>
            ))}
          </ul>
        )}
        <Boto onClick={() => obre({ que: 'convida' })}>Convida algú</Boto>
      </Seccio>

      {dades.convits.length > 0 && (
        <Seccio titol="Enllaços per fer servir">
          <ul className="ut-llista ut-llista--tancada">
            {dades.convits.map((convit) => (
              <li key={convit.id} className="ut-fila">
                <div className="ut-fila__text">
                  <span className="ut-fort">{convit.nom}</span>
                  <span className="ut-detall">
                    {convit.rol ? NOM_ROL[convit.rol] : 'Contrasenya nova'} · caduca el{' '}
                    {quan(convit.caduca)}
                  </span>
                </div>
                <Accio
                  aria-label={`Anul·la l'enllaç de ${convit.nom}`}
                  disabled={enviament.enviant}
                  onClick={() =>
                    void envia('anulla-convit', { id: convit.id }, () => (
                      <p>L'enllaç de {convit.nom} ja no val.</p>
                    ))
                  }
                >
                  Anul·la'l
                </Accio>
              </li>
            ))}
          </ul>
        </Seccio>
      )}

      <Seccio
        titol="PIN"
        detall={
          dades.pin
            ? `Qui el té ho pot canviar tot, menys decidir qui hi entra. Al registre hi surt com a «PIN ${p.del}», sense nom.`
            : "Ara només s'hi entra amb un compte. Un PIN el pot compartir més d'una persona, però no se sap qui ha fet què."
        }
      >
        <div className="ub-botons">
          <Boto segon onClick={() => obre({ que: 'pin' })}>
            {dades.pin ? 'Fes un PIN nou' : 'Posa-hi un PIN'}
          </Boto>
          {dades.pin && <Accio onClick={() => obre({ que: 'treu-pin' })}>Treu el PIN</Accio>}
        </div>
      </Seccio>

      {obert?.que === 'convida' && (
        <FullFormulari
          titol="Convida algú"
          si="Fes l'enllaç"
          enviant={enviament.enviant}
          focus={primer}
          tanca={tanca}
          envia={() =>
            void envia<{ convit: string }>('convida', { nom, rol }, ({ convit }) => (
              <EnllacNou convit={convit} nom={nom.trim()} />
            ))
          }
        >
          <Camp etiqueta="Nom" error={enviament.error || undefined}>
            {(camp) => (
              <input
                {...camp}
                ref={primer}
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                maxLength={MAX_NOM}
                required
                autoComplete="off"
              />
            )}
          </Camp>
          <TriaRol definicio={definicio} valor={rol} canvia={setRol} />
        </FullFormulari>
      )}
      {obert?.que === 'rol' && (
        <Confirma
          {...comu}
          titol={`Canvia el rol de ${obert.persona.nom}`}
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
          titol="Fer un enllaç?"
          si="Fes-lo"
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
          titol={`Treure l'accés a ${obert.persona.nom}?`}
          si="Treu-l'hi"
          perill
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
          titol={dades.pin ? 'Fer un PIN nou?' : 'Posar-hi un PIN?'}
          si={dades.pin ? 'Fes-ne un' : "Posa-l'hi"}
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
          titol="Treure el PIN?"
          si="Treu-lo"
          confirma={() =>
            void envia('pin', { treu: true }, () => <p>Ara només s'hi entra amb un compte.</p>)
          }
        >
          <p>Només s'hi podrà entrar amb un compte. Qui hi hagi entrat amb el PIN en sortirà.</p>
        </Confirma>
      )}
    </main>
  )
}
