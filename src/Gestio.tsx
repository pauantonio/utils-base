import { Boto, Camp, Casella } from '@utils/estil'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import {
  MAX_NOM,
  MIN_PIN_MESTRE,
  NOM_ROL,
  aAdreca,
  majuscula,
  paraules,
  type Definicio,
  type Rol,
} from '../comu/definicio'
import { Compte } from './Compte'
import { fes, missatgeDe, useDades, useEnviament, type Estat } from './crida'
import { Entrada } from './Entrada'
import {
  Accio,
  CampNova,
  Carregant,
  Confirma,
  Dialeg,
  EnllacNou,
  NoArriba,
  Pagina,
  PinNou,
  hiHasEntrat,
  useNota,
  quan,
} from './peces'

interface Instancia {
  adreca: string
  nom: string
  arxivada: boolean
  pin: boolean
  persones: number
}
interface Mestre {
  id: number
  nom: string
  usuari: string
  jo: boolean | null
}
interface Mestres {
  persones: Mestre[]
  convits: { id: number; tipus: string; nom: string; caduca: string }[]
}

type Obert =
  | { que: 'crea' | 'convida' }
  | { que: 'canvia' | 'arxiva'; instancia: Instancia }
  | { que: 'treu' | 'contrasenya'; mestre: Mestre }
  | null

export interface PropsGestio {
  definicio: Definicio
  eina: string
  /** Com es diu anar a veure'n una: «Obre la calculadora» */
  obre: string
  /** Què cal saber d'una de nova: «Els preus són d'exemple.» */
  enCrear?: string
}

const comHiEntren = ({ pin, persones }: Instancia) =>
  [
    pin && 'PIN',
    persones > 0 && (persones === 1 ? '1 compte' : `${persones} comptes`),
    !pin && !persones && 'encara no hi entra ningú',
  ]
    .filter(Boolean)
    .join(' i ')

/** /gestio: totes les instàncies. Només per a qui és mestre. */
export function Gestio(props: PropsGestio) {
  const p = paraules(props.definicio)
  const { dades: estat, error, recarrega } = useDades<Estat>('estat')
  const titol = majuscula(p.tots)
  const { eina } = props

  if (!estat)
    return error ? (
      <Pagina titol={titol} eina={eina}>
        <NoArriba missatge={error.message} />
      </Pagina>
    ) : (
      <Carregant />
    )
  if (!estat.sessio)
    return (
      <Pagina titol={titol} eina={eina}>
        <div className="ub-cos">
          <Entrada pin comptes={estat.comptes} etiquetaPin="PIN mestre" fet={recarrega} />
        </div>
      </Pagina>
    )

  const surt = (
    <Accio onClick={() => void fes('surt').then(recarrega, (e) => alert(missatgeDe(e)))}>
      Surt
    </Accio>
  )
  const { persona } = estat.sessio
  if (estat.sessio.rol !== 'mestre')
    return (
      <Pagina
        titol={`${majuscula(p.g('els teus', 'les teves'))} ${p.plural}`}
        eina={eina}
        enllacos={surt}
      >
        <LesMeves definicio={props.definicio} />
      </Pagina>
    )
  return (
    <Pagina titol={titol} eina={eina} enllacos={surt} detall={hiHasEntrat(estat.sessio)}>
      <Totes {...props} />
      {persona && (
        <div className="ub-cos ub-cos--seguit">
          <Compte persona={persona} />
        </div>
      )}
    </Pagina>
  )
}

/** Un compte que no és mestre hi troba els seus llocs. */
function LesMeves({ definicio }: { definicio: Definicio }) {
  const p = paraules(definicio)
  const { dades, error } = useDades<{ instancies: { adreca: string; nom: string; rol: Rol }[] }>(
    'les-meves',
  )
  if (!dades) return error ? <NoArriba missatge={error.message} /> : <Carregant />
  return (
    <div className="ub-cos">
      {dades.instancies.length === 0 && <p>Ara mateix no tens accés a cap {p.nom}.</p>}
      <ul className="ut-llista">
        {dades.instancies.map(({ adreca, nom, rol }) => (
          <li key={adreca}>
            <div>
              <h2>
                <a href={`/${adreca}/admin`}>{nom}</a>
              </h2>
              <p className="ub-detall">{NOM_ROL[rol]}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Totes({ definicio, obre: obreNom, enCrear }: PropsGestio) {
  const p = paraules(definicio)
  const { dades, error, recarrega } = useDades<{ instancies: Instancia[] }>('instancies')
  const mestres = useDades<Mestres>('mestres')
  const [obert, setObert] = useState<Obert>(null)
  const { nota, anota } = useNota()
  const [nomMestre, setNomMestre] = useState('')
  const enviament = useEnviament()
  const formulari = useId()

  if (!dades || !mestres.dades) {
    const problema = error ?? mestres.error
    return problema ? <NoArriba missatge={problema.message} /> : <Carregant />
  }

  const obre = (nou: Obert) => {
    enviament.setError('')
    setNomMestre('')
    setObert(nou)
  }
  const tanca = () => obre(null)

  const envia = <T,>(
    accio: string,
    cos: unknown,
    instancia: string | null,
    explica: (dades: T) => ReactNode,
  ) =>
    enviament.envia(async () => {
      const resposta = await fes<T>(accio, cos, instancia)
      tanca()
      anota(explica(resposta))
      await Promise.all([recarrega(), mestres.recarrega()])
    })

  const comu = { enviant: enviament.enviant, error: enviament.error, tanca }
  const obertes = dades.instancies.filter((una) => !una.arxivada)
  const arxivades = dades.instancies.filter((una) => una.arxivada)

  return (
    <div className="ub-cos">
      {nota}

      {obertes.length === 0 && <p>Encara no n'hi ha cap.</p>}
      {obertes.length > 0 && (
        <ul className="ut-llista">
          {obertes.map((instancia) => (
            <li key={instancia.adreca}>
              <div>
                <h2>{instancia.nom}</h2>
                <p className="ub-detall">
                  /{instancia.adreca} · {comHiEntren(instancia)}
                </p>
                <div className="ub-enllacos">
                  <a href={`/${instancia.adreca}/admin`}>Administra</a>
                  <a href={`/${instancia.adreca}`}>{obreNom}</a>
                  <a href={`/${instancia.adreca}/admin/acces`}>Qui hi entra</a>
                  <Accio onClick={() => obre({ que: 'canvia', instancia })}>Nom i adreça</Accio>
                  <Accio onClick={() => obre({ que: 'arxiva', instancia })}>
                    {p.g("Arxiva'l", 'Arxiva-la')}
                  </Accio>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Boto onClick={() => obre({ que: 'crea' })}>{majuscula(p.nou)}</Boto>

      {arxivades.length > 0 && (
        <>
          <h2>{p.g('Arxivats', 'Arxivades')}</h2>
          <p className="ub-detall">
            Només {p.g('els', 'les')} veu qui és mestre. {p.g('Els', 'Les')} pots anar preparant
            abans de {p.g('tornar-los', 'tornar-les')} a obrir.
          </p>
          <ul className="ut-llista">
            {arxivades.map((instancia) => (
              <li key={instancia.adreca}>
                <div>
                  <h3>{instancia.nom}</h3>
                  <p className="ub-detall">/{instancia.adreca}</p>
                  <div className="ub-enllacos">
                    <Accio
                      disabled={enviament.enviant}
                      onClick={() =>
                        void envia('arxiva', { arxivada: false }, instancia.adreca, () => (
                          <p>
                            «{instancia.nom}» torna a estar {p.g('obert', 'oberta')} a /
                            {instancia.adreca}, tal com estava.
                          </p>
                        ))
                      }
                    >
                      {p.g("Desarxiva'l", 'Desarxiva-la')}
                    </Accio>
                    <a href={`/${instancia.adreca}/admin`}>Administra</a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Comptes mestres</h2>
      <p className="ub-detall">
        Entren aquí i al panell de {p.tots}. Són l'alternativa a compartir el PIN mestre.
      </p>
      {mestres.dades.persones.length + mestres.dades.convits.length > 0 && (
        <ul className="ut-llista">
          {mestres.dades.persones.map((mestre) => (
            <li key={mestre.id}>
              <div>
                <h3>
                  {mestre.nom}
                  {mestre.jo && ' (tu)'}
                </h3>
                <p className="ub-detall">{mestre.usuari}</p>
                <div className="ub-enllacos">
                  {!mestre.jo && (
                    <Accio onClick={() => obre({ que: 'contrasenya', mestre })}>
                      Contrasenya oblidada
                    </Accio>
                  )}
                  <Accio onClick={() => obre({ que: 'treu', mestre })}>Deixa de ser mestre</Accio>
                </div>
              </div>
            </li>
          ))}
          {mestres.dades.convits.map((convit) => (
            <li key={`convit-${convit.id}`}>
              <div>
                <h3>{convit.nom}</h3>
                <p className="ub-detall">
                  {convit.tipus === 'mestre' ? 'Enllaç per fer servir' : 'Contrasenya nova'} ·
                  caduca el {quan(convit.caduca)}
                </p>
                <div className="ub-enllacos">
                  <Accio
                    disabled={enviament.enviant}
                    onClick={() =>
                      void envia('anulla-convit-mestre', { id: convit.id }, null, () => (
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
      )}
      <Boto segon onClick={() => obre({ que: 'convida' })}>
        Afegeix un compte mestre
      </Boto>

      <h2>PIN mestre</h2>
      <p className="ub-detall">
        Obre el mateix que un compte mestre. Quan el canviïs, qui hagi entrat amb el d'ara en
        sortirà.
      </p>
      <PinMestre fet={() => anota(<p>PIN mestre canviat.</p>)} />

      {obert?.que === 'crea' && (
        <DialegInstancia
          definicio={definicio}
          tanca={tanca}
          fet={async (nova) => {
            tanca()
            anota(
              <>
                <p>
                  «{nova.nom}» ja és a /{nova.adreca}. {enCrear}
                </p>
                {nova.pin && <PinNou pin={nova.pin} />}
                {nova.convit && <EnllacNou convit={nova.convit} nom={nova.propietat} />}
              </>,
            )
            await recarrega()
          }}
        />
      )}
      {obert?.que === 'canvia' && (
        <DialegInstancia
          definicio={definicio}
          abans={obert.instancia}
          tanca={tanca}
          fet={async ({ nom, adreca }) => {
            tanca()
            anota(
              <p>
                Desat: «{nom}», a /{adreca}.
              </p>,
            )
            await recarrega()
          }}
        />
      )}
      {obert?.que === 'arxiva' && (
        <Confirma
          {...comu}
          titol={`Arxivem ${p.el}?`}
          si={p.g("Sí, arxiva'l", 'Sí, arxiva-la')}
          confirma={() =>
            void envia('arxiva', { arxivada: true }, obert.instancia.adreca, () => (
              <p>
                «{obert.instancia.nom}» està {p.g('arxivat', 'arxivada')}.
              </p>
            ))
          }
        >
          <p>
            Ningú no podrà veure «{obert.instancia.nom}» ni entrar al seu panell, menys qui és
            mestre. No s'esborra res: {p.g('el', 'la')} pots desarxivar quan vulguis.
          </p>
        </Confirma>
      )}
      {obert?.que === 'convida' && (
        <Dialeg
          titol="Compte mestre"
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
          <form
            id={formulari}
            className="ub-formulari"
            onSubmit={(esdeveniment) => {
              esdeveniment.preventDefault()
              const nom = nomMestre.trim()
              void envia<{ convit: string }>('convida-mestre', { nom }, null, ({ convit }) => (
                <EnllacNou convit={convit} nom={nom} />
              ))
            }}
          >
            <p>Podrà fer-ho tot a {p.tots}, com tu.</p>
            <Camp etiqueta="Nom" error={enviament.error || undefined}>
              {(camp) => (
                <input
                  {...camp}
                  value={nomMestre}
                  onChange={(e) => setNomMestre(e.target.value)}
                  maxLength={MAX_NOM}
                  required
                  autoFocus
                  autoComplete="off"
                />
              )}
            </Camp>
          </form>
        </Dialeg>
      )}
      {obert?.que === 'contrasenya' && (
        <Confirma
          {...comu}
          titol="Fem un enllaç?"
          si="Sí, fes-lo"
          confirma={() =>
            void envia<{ convit: string }>(
              'contrasenya-mestre',
              { persona: obert.mestre.id },
              null,
              ({ convit }) => <EnllacNou convit={convit} nom={obert.mestre.nom} />,
            )
          }
        >
          <p>
            Servirà perquè {obert.mestre.nom} triï una contrasenya nova. La d'ara continuarà
            funcionant fins que l'obri.
          </p>
        </Confirma>
      )}
      {obert?.que === 'treu' && (
        <Confirma
          {...comu}
          titol={`${obert.mestre.nom} deixa de ser mestre?`}
          si="Sí, treu-l'hi"
          confirma={() =>
            void enviament.envia(async () => {
              await fes('treu-mestre', { persona: obert.mestre.id })
              // Si era el compte propi, ja no es pot ser aquí
              if (obert.mestre.jo) return window.location.reload()
              tanca()
              anota(<p>{obert.mestre.nom} ja no pot entrar aquí.</p>)
              await mestres.recarrega()
            })
          }
        >
          <p>
            Continuarà entrant només on tingui un accés propi. Si no en té cap, el compte
            s'esborrarà. Si sap el PIN mestre, canvia'l després.
          </p>
        </Confirma>
      )}
    </div>
  )
}

interface Creada {
  adreca: string
  nom: string
  pin: string | null
  convit: string | null
  propietat: string
}

/** Demana nom i adreça i, si és nova, com s'hi entrarà */
function DialegInstancia({
  definicio,
  abans,
  tanca,
  fet,
}: {
  definicio: Definicio
  abans?: Instancia
  tanca: () => void
  fet: (nova: Creada) => Promise<void>
}) {
  const p = paraules(definicio)
  const [nom, setNom] = useState(abans?.nom ?? '')
  // Fins que no s'escriu a mà, l'adreça segueix el nom
  const [escrita, setEscrita] = useState<string | null>(abans?.adreca ?? null)
  const [pin, setPin] = useState(true)
  const [compte, setCompte] = useState(false)
  const [propietat, setPropietat] = useState('')
  const { enviant, error, envia } = useEnviament()
  const formulari = useId()
  const adreca = aAdreca(escrita ?? nom)

  const desa = (esdeveniment: FormEvent) => {
    esdeveniment.preventDefault()
    void envia(async () => {
      const dades = abans
        ? await fes<Creada>('canvia', { nom, adreca }, abans.adreca)
        : await fes<Creada>('crea', { nom, adreca, pin, ...(compte && { propietat }) })
      await fet({ ...dades, propietat: propietat.trim() })
    })
  }

  return (
    <Dialeg
      titol={abans ? 'Nom i adreça' : majuscula(p.nou)}
      tanca={tanca}
      accions={
        <>
          <Boto segon onClick={tanca}>
            Deixa-ho
          </Boto>
          <Boto type="submit" form={formulari} disabled={enviant || (!abans && !pin && !compte)}>
            {abans ? "Desa'ls" : p.g("Crea'l", 'Crea-la')}
          </Boto>
        </>
      }
    >
      <form id={formulari} className="ub-formulari" onSubmit={desa}>
        <Camp etiqueta="Nom">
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
        <Camp
          etiqueta="Adreça"
          ajuda={`${window.location.host}/${adreca || '…'}`}
          error={error || undefined}
        >
          {(camp) => (
            <input
              {...camp}
              value={escrita ?? adreca}
              onChange={(e) => setEscrita(e.target.value)}
              required
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Camp>
        {abans ? (
          <p className="ub-detall">Els enllaços amb l'adreça d'ara hi continuaran portant.</p>
        ) : (
          <fieldset className="ub-tria">
            <legend>Com s'hi entrarà</legend>
            <Casella checked={pin} onChange={(e) => setPin(e.target.checked)}>
              Amb un PIN
            </Casella>
            <Casella checked={compte} onChange={(e) => setCompte(e.target.checked)}>
              Amb comptes
            </Casella>
            {!pin && !compte && <p className="ub-detall">Tria'n com a mínim una.</p>}
          </fieldset>
        )}
        {!abans && compte && (
          <Camp
            etiqueta="Qui en serà responsable"
            ajuda="Rebrà un enllaç, i podrà convidar els altres"
          >
            {(camp) => (
              <input
                {...camp}
                value={propietat}
                onChange={(e) => setPropietat(e.target.value)}
                maxLength={MAX_NOM}
                required
                autoComplete="off"
              />
            )}
          </Camp>
        )}
      </form>
    </Dialeg>
  )
}

function PinMestre({ fet }: { fet: () => void }) {
  const [pin, setPin] = useState('')
  const { enviant, error, envia } = useEnviament()
  return (
    <form
      className="ub-formulari"
      onSubmit={(esdeveniment) => {
        esdeveniment.preventDefault()
        void envia(async () => {
          await fes('pin-mestre', { pin })
          setPin('')
          fet()
        })
      }}
    >
      <CampNova
        etiqueta="PIN mestre nou"
        ensenya="Ensenya'l"
        minim={MIN_PIN_MESTRE}
        valor={pin}
        canvia={setPin}
        error={error || undefined}
      />
      <Boto segon type="submit" disabled={enviant}>
        Canvia'l
      </Boto>
    </form>
  )
}
