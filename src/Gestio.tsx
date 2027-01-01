import { Boto, Camp, Casella, MenuOpcions, Opcio } from '@utils/estil'
import { useRef, useState, type ReactNode } from 'react'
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
import { fes, useDades, useEnviament, type Estat } from './crida'
import { Entrada } from './Entrada'
import {
  Accio,
  CampNova,
  Carregant,
  Confirma,
  EnllacNou,
  FullFormulari,
  NoArriba,
  Pagina,
  PinNou,
  Seccio,
  Surt,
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
  | { que: 'canvia' | 'arxiva' | 'esborra'; instancia: Instancia }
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
    persones > 0 && (persones === 1 ? '1\u00a0compte' : `${persones}\u00a0comptes`),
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
      <Pagina titol={titol} eina={eina} sola>
        <NoArriba missatge={error.message} />
      </Pagina>
    ) : (
      <Carregant />
    )
  if (!estat.sessio)
    return (
      <Pagina titol={titol} eina={eina} sola>
        <Entrada pin comptes={estat.comptes} etiquetaPin="PIN mestre" fet={recarrega} />
      </Pagina>
    )

  const surt = <Surt fet={recarrega} />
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
      <Totes {...props} compte={persona && <Compte persona={persona} />} />
    </Pagina>
  )
}

/** Un compte que no és mestre hi troba els seus llocs. */
function LesMeves({ definicio }: { definicio: Definicio }) {
  const p = paraules(definicio)
  const { dades, error } = useDades<{ instancies: { adreca: string; nom: string; rol: Rol }[] }>(
    'les-meves',
  )
  if (!dades && !error) return <Carregant />
  return (
    <main className="ub-cos">
      {!dades ? (
        <NoArriba missatge={error!.message} />
      ) : dades.instancies.length === 0 ? (
        <p>Ara mateix no tens accés a cap {p.nom}.</p>
      ) : (
        <ul className="ut-llista ut-llista--tancada">
          {dades.instancies.map(({ adreca, nom, rol }) => (
            <li key={adreca} className="ut-fila">
              <a className="ut-fila__text" href={`/${adreca}/admin`}>
                <span className="ut-fort">{nom}</span>
                <span className="ut-detall">{NOM_ROL[rol]}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function Totes({ definicio, obre: obreNom, enCrear, compte }: PropsGestio & { compte: ReactNode }) {
  const p = paraules(definicio)
  const { dades, error, recarrega } = useDades<{ instancies: Instancia[] }>('instancies')
  const mestres = useDades<Mestres>('mestres')
  const [obert, setObert] = useState<Obert>(null)
  const { nota, anota } = useNota()
  const [nomMestre, setNomMestre] = useState('')
  const [confirmada, setConfirmada] = useState('')
  const enviament = useEnviament()
  const primer = useRef<HTMLInputElement>(null)

  if (!dades || !mestres.dades) {
    const problema = error ?? mestres.error
    return problema ? (
      <main className="ub-cos">
        <NoArriba missatge={problema.message} />
      </main>
    ) : (
      <Carregant />
    )
  }

  const obre = (nou: Obert) => {
    enviament.setError('')
    setNomMestre('')
    setConfirmada('')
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
    <main className="ub-cos">
      {nota}

      <div className="ub-seccio">
        {obertes.length === 0 ? (
          <p>Encara no n'hi ha cap.</p>
        ) : (
          <ul className="ut-llista ut-llista--tancada">
            {obertes.map((instancia) => (
              <li key={instancia.adreca} className="ut-fila">
                <a className="ut-fila__text" href={`/${instancia.adreca}/admin`}>
                  <span className="ut-fort">{instancia.nom}</span>
                  <span className="ut-detall">
                    /{instancia.adreca} · {comHiEntren(instancia)}
                  </span>
                </a>
                <MenuOpcions nom={`Opcions de ${instancia.nom}`}>
                  <Opcio onClick={() => ves(`/${instancia.adreca}`)}>{obreNom}</Opcio>
                  <Opcio onClick={() => ves(`/${instancia.adreca}/admin/acces`)}>
                    Mira qui hi entra
                  </Opcio>
                  <Opcio onClick={() => obre({ que: 'canvia', instancia })}>
                    Canvia el nom o l'adreça
                  </Opcio>
                  <Opcio onClick={() => obre({ que: 'arxiva', instancia })}>
                    {p.g("Arxiva'l", 'Arxiva-la')}
                  </Opcio>
                </MenuOpcions>
              </li>
            ))}
          </ul>
        )}
        <Boto onClick={() => obre({ que: 'crea' })}>Afegeix {p.un}</Boto>
      </div>

      {arxivades.length > 0 && (
        <Seccio
          titol={p.g('Arxivats', 'Arxivades')}
          detall={`${definicio.arxivada ? 'Al seu panell només hi entra' : `Només ${p.g('els', 'les')} veu`} qui és mestre. ${p.g('Els', 'Les')} pots anar preparant abans de ${p.g('tornar-los', 'tornar-les')} a obrir.`}
        >
          <ul className="ut-llista ut-llista--tancada">
            {arxivades.map((instancia) => (
              <li key={instancia.adreca} className="ut-fila">
                <a className="ut-fila__text" href={`/${instancia.adreca}/admin`}>
                  <span className="ut-fort">{instancia.nom}</span>
                  <span className="ut-detall">/{instancia.adreca}</span>
                </a>
                <Accio
                  aria-label={`Desarxiva «${instancia.nom}»`}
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
                <MenuOpcions nom={`Opcions de ${instancia.nom}`}>
                  <Opcio onClick={() => obre({ que: 'canvia', instancia })}>
                    Canvia el nom o l'adreça
                  </Opcio>
                  <Opcio perill onClick={() => obre({ que: 'esborra', instancia })}>
                    {p.g("Esborra'l", 'Esborra-la')} per sempre
                  </Opcio>
                </MenuOpcions>
              </li>
            ))}
          </ul>
        </Seccio>
      )}

      <Seccio
        titol="Comptes mestres"
        detall={`Entren aquí i al panell de ${p.tots}. Són l'alternativa a compartir el PIN mestre.`}
      >
        {mestres.dades.persones.length + mestres.dades.convits.length > 0 && (
          <ul className="ut-llista ut-llista--tancada">
            {mestres.dades.persones.map((mestre) => (
              <li key={mestre.id} className="ut-fila">
                <div className="ut-fila__text">
                  <span className="ut-fort">
                    {mestre.nom}
                    {mestre.jo && ' (tu)'}
                  </span>
                  <span className="ut-detall">{mestre.usuari}</span>
                </div>
                <MenuOpcions nom={`Opcions de ${mestre.nom}`}>
                  {!mestre.jo && (
                    <Opcio
                      detall="Si no la recorda"
                      onClick={() => obre({ que: 'contrasenya', mestre })}
                    >
                      Refés la contrasenya
                    </Opcio>
                  )}
                  <Opcio perill onClick={() => obre({ que: 'treu', mestre })}>
                    Treu el permís de mestre
                  </Opcio>
                </MenuOpcions>
              </li>
            ))}
            {mestres.dades.convits.map((convit) => (
              <li key={`convit-${convit.id}`} className="ut-fila">
                <div className="ut-fila__text">
                  <span className="ut-fort">{convit.nom}</span>
                  <span className="ut-detall">
                    {convit.tipus === 'mestre' ? 'Enllaç per fer servir' : 'Contrasenya nova'} ·
                    caduca el {quan(convit.caduca)}
                  </span>
                </div>
                <Accio
                  aria-label={`Anul·la l'enllaç de ${convit.nom}`}
                  disabled={enviament.enviant}
                  onClick={() =>
                    void envia('anulla-convit-mestre', { id: convit.id }, null, () => (
                      <p>L'enllaç de {convit.nom} ja no val.</p>
                    ))
                  }
                >
                  Anul·la'l
                </Accio>
              </li>
            ))}
          </ul>
        )}
        <Boto segon onClick={() => obre({ que: 'convida' })}>
          Afegeix un compte mestre
        </Boto>
      </Seccio>

      <Seccio
        titol="PIN mestre"
        detall="Obre el mateix que un compte mestre. Quan el canviïs, qui hagi entrat amb el d'ara en sortirà."
      >
        <PinMestre fet={() => anota(<p>PIN mestre canviat.</p>)} />
      </Seccio>

      {compte}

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
          titol={`Arxivar ${p.el}?`}
          si={p.g("Arxiva'l", 'Arxiva-la')}
          confirma={() =>
            void envia('arxiva', { arxivada: true }, obert.instancia.adreca, () => (
              <p>
                «{obert.instancia.nom}» està {p.g('arxivat', 'arxivada')}.
              </p>
            ))
          }
        >
          <p>
            {definicio.arxivada
              ? `${definicio.arxivada} Al panell de «${obert.instancia.nom}» només hi podrà entrar qui és mestre.`
              : `Ningú no podrà veure «${obert.instancia.nom}» ni entrar al seu panell, menys qui és mestre.`}{' '}
            No s'esborra res: {p.g('el', 'la')} pots desarxivar quan vulguis.
          </p>
        </Confirma>
      )}
      {obert?.que === 'esborra' && (
        <FullFormulari
          titol={`Esborrar ${p.el} per sempre?`}
          si={p.g("Esborra'l", 'Esborra-la')}
          perill
          enviant={enviament.enviant}
          atura={confirmada.trim() !== obert.instancia.adreca}
          focus={primer}
          tanca={tanca}
          envia={() =>
            void envia('esborra', { adreca: confirmada.trim() }, obert.instancia.adreca, () => (
              <p>«{obert.instancia.nom}» ja no hi és.</p>
            ))
          }
        >
          <p>
            S'esborrarà «{obert.instancia.nom}» amb totes les seves dades i els comptes de qui només
            entrava aquí. No es pot desfer.
          </p>
          <Camp
            etiqueta="Adreça"
            ajuda={`Per confirmar-ho, escriu ${obert.instancia.adreca}`}
            error={enviament.error || undefined}
          >
            {(camp) => (
              <input
                {...camp}
                ref={primer}
                value={confirmada}
                onChange={(e) => setConfirmada(e.target.value)}
                required
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </Camp>
        </FullFormulari>
      )}
      {obert?.que === 'convida' && (
        <FullFormulari
          titol="Compte mestre nou"
          si="Fes l'enllaç"
          enviant={enviament.enviant}
          focus={primer}
          tanca={tanca}
          envia={() => {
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
                ref={primer}
                value={nomMestre}
                onChange={(e) => setNomMestre(e.target.value)}
                maxLength={MAX_NOM}
                required
                autoComplete="off"
              />
            )}
          </Camp>
        </FullFormulari>
      )}
      {obert?.que === 'contrasenya' && (
        <Confirma
          {...comu}
          titol="Fer un enllaç?"
          si="Fes-lo"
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
          titol="Treure el permís de mestre?"
          si="Treu-l'hi"
          perill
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
            {obert.mestre.nom} continuarà entrant només on tingui un accés propi. Si no en té cap,
            el compte s'esborrarà. Si sap el PIN mestre, canvia'l després.
          </p>
        </Confirma>
      )}
    </main>
  )
}

const ves = (adreca: string) => window.location.assign(adreca)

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
  const primer = useRef<HTMLInputElement>(null)
  const adreca = aAdreca(escrita ?? nom)

  const desa = () =>
    void envia(async () => {
      const dades = abans
        ? await fes<Creada>('canvia', { nom, adreca }, abans.adreca)
        : await fes<Creada>('crea', { nom, adreca, pin, ...(compte && { propietat }) })
      await fet({ ...dades, propietat: propietat.trim() })
    })

  return (
    <FullFormulari
      titol={abans ? "Canvia el nom o l'adreça" : majuscula(p.nou)}
      si={abans ? 'Desa' : p.g("Crea'l", 'Crea-la')}
      enviant={enviant}
      atura={!abans && !pin && !compte}
      focus={primer}
      envia={desa}
      tanca={tanca}
    >
      <Camp etiqueta="Nom">
        {(camp) => (
          <input
            {...camp}
            value={nom}
            ref={primer}
            onChange={(e) => setNom(e.target.value)}
            maxLength={MAX_NOM}
            required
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
        <p className="ut-detall">Els enllaços amb l'adreça d'ara hi continuaran portant.</p>
      ) : (
        <fieldset className="ub-tria">
          <legend className="ut-apartat">Com s'hi entrarà</legend>
          <Casella checked={pin} onChange={(e) => setPin(e.target.checked)}>
            Amb un PIN
          </Casella>
          <Casella checked={compte} onChange={(e) => setCompte(e.target.checked)}>
            Amb comptes
          </Casella>
          {!pin && !compte && <p className="ut-detall">Tria'n com a mínim una.</p>}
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
    </FullFormulari>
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
      <Boto segon type="submit" ocupat={enviant}>
        {enviant ? 'Canviant-lo…' : "Canvia'l"}
      </Boto>
    </form>
  )
}
