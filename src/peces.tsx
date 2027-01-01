import { Avis, Boto, Camp, Casella, Full, Signatura } from '@utils/estil'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react'
import { fes, missatgeDe, type Sessio } from './crida'

/** Una pàgina sencera. Si només diu o demana una cosa, `sola` la posa al mig. */
export function Pagina({
  titol,
  enllacos,
  detall,
  sola,
  eina,
  children,
}: {
  titol: string
  enllacos?: ReactNode
  detall?: ReactNode
  sola?: boolean
  eina: string
  children: ReactNode
}) {
  useEffect(() => {
    document.title = `${titol} · utils/${eina}`
  }, [titol, eina])
  const barra = enllacos && <nav className="ut-barra ub-barra">{enllacos}</nav>
  return (
    <div className="ub-pagina">
      {sola ? (
        <>
          {barra}
          <main className="ub-sola">
            <h1 className="ut-titol">{titol}</h1>
            {children}
          </main>
        </>
      ) : (
        <>
          <header className="ub-cap">
            {barra}
            <h1 className="ut-titol">{titol}</h1>
            {detall && <p className="ut-detall">{detall}</p>}
          </header>
          {children}
        </>
      )}
      <footer className="ub-peu">
        <Signatura eina={eina} />
      </footer>
    </div>
  )
}

export function Seccio({
  titol,
  detall,
  children,
}: {
  titol: string
  detall?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="ub-seccio">
      <div>
        <h2 className="ut-seccio">{titol}</h2>
        {detall && <p className="ut-detall">{detall}</p>}
      </div>
      {children}
    </section>
  )
}

export const Carregant = () => <div className="ub-carregant" role="status" aria-label="Carregant" />

export function NoArriba({ missatge }: { missatge: string }) {
  return (
    <>
      <p role="alert">{missatge}</p>
      <Boto onClick={() => window.location.reload()}>Torna-ho a provar</Boto>
    </>
  )
}

/** Un botó que sembla un enllaç */
export const Accio = (props: ComponentProps<'button'>) => (
  <button type="button" {...props} className="ut-enllac" />
)

export const Surt = ({ fet }: { fet: () => unknown }) => (
  <Accio onClick={() => void fes('surt').then(fet, (e) => alert(missatgeDe(e)))}>Surt</Accio>
)

/** El que acaba de passar. Pot portar un PIN o un enllaç que no es tornaran a veure. */
export function Nota({ error, children }: { error?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Sense tornar-ho: en alguns navegadors és una promesa, i React hi espera una funció
    void ref.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div ref={ref} className="ub-nota">
      <Avis error={error}>{children}</Avis>
    </div>
  )
}

/** L'última nota, i com posar-ne una altra */
export function useNota() {
  const [nota, setNota] = useState<{ clau: number; que: ReactNode } | null>(null)
  return {
    nota: nota && <Nota key={nota.clau}>{nota.que}</Nota>,
    anota: (que: ReactNode) => setNota((abans) => ({ clau: (abans?.clau ?? 0) + 1, que })),
  }
}

export const PinNou = ({ pin }: { pin: string }) => (
  <p>
    El PIN és <strong className="ub-pin">{pin}</strong>. Apunta'l ara: no es tornarà a ensenyar.
  </p>
)

export function EnllacNou({ convit, nom }: { convit: string; nom: string }) {
  const [copiat, setCopiat] = useState(false)
  const camp = useRef<HTMLInputElement>(null)
  const adreca = `${window.location.origin}/convit#${convit}`
  async function copia() {
    try {
      await navigator.clipboard.writeText(adreca)
      setCopiat(true)
    } catch {
      // Sense permís per copiar, queda seleccionat i es pot fer a mà
      camp.current?.select()
    }
  }
  return (
    <>
      <p>
        Passa aquest enllaç a {nom}. Serveix un sol cop, caduca d'aquí a set dies i no es tornarà a
        ensenyar.
      </p>
      <div className="ub-copia">
        <input
          className="ut-entrada"
          ref={camp}
          readOnly
          value={adreca}
          aria-label={`Enllaç per a ${nom}`}
          onFocus={(e) => e.target.select()}
        />
        <Boto segon onClick={copia}>
          {copiat ? 'Copiat' : "Copia'l"}
        </Boto>
      </div>
    </>
  )
}

/** Un full que pregunta. El focus va a la resposta que no canvia res. */
export function Confirma({
  titol,
  si,
  perill,
  enviant,
  error,
  confirma,
  tanca,
  children,
}: {
  titol: string
  si: string
  /** No es pot desfer del tot */
  perill?: boolean
  enviant: boolean
  error: string
  confirma: () => void
  tanca: () => void
  children: ReactNode
}) {
  const deixa = useRef<HTMLButtonElement>(null)
  return (
    <Full
      titol={titol}
      onTanca={tanca}
      focus={deixa}
      accions={
        <>
          <Boto segon ref={deixa} onClick={tanca}>
            Deixa-ho
          </Boto>
          <Boto perill={perill} onClick={confirma} ocupat={enviant}>
            {si}
          </Boto>
        </>
      }
    >
      {children}
      {error && <Avis error>{error}</Avis>}
    </Full>
  )
}

/** Un full amb un formulari. `focus` és el primer camp. */
export function FullFormulari({
  titol,
  si,
  perill,
  enviant,
  atura,
  focus,
  envia,
  tanca,
  children,
}: {
  titol: string
  si: string
  /** No es pot desfer */
  perill?: boolean
  enviant: boolean
  /** Encara no es pot enviar */
  atura?: boolean
  focus: RefObject<HTMLInputElement | null>
  envia: () => void
  tanca: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <Full
      titol={titol}
      onTanca={tanca}
      focus={focus}
      accions={
        <>
          <Boto segon onClick={tanca}>
            Deixa-ho
          </Boto>
          <Boto type="submit" form={id} perill={perill} ocupat={enviant} disabled={atura}>
            {si}
          </Boto>
        </>
      }
    >
      <form
        id={id}
        className="ub-formulari"
        onSubmit={(esdeveniment) => {
          esdeveniment.preventDefault()
          envia()
        }}
      >
        {children}
      </form>
    </Full>
  )
}

/** Una contrasenya nova: en lloc de demanar-la dos cops, es pot mirar */
export function CampNova({
  etiqueta,
  minim,
  valor,
  canvia,
  error,
  ensenya = 'Ensenya-la',
}: {
  etiqueta: string
  minim: number
  ensenya?: string
  valor: string
  canvia: (valor: string) => void
  error?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="ub-nova">
      <Camp etiqueta={etiqueta} ajuda={`Com a mínim ${minim} caràcters`} error={error}>
        {(camp) => (
          <input
            {...camp}
            type={visible ? 'text' : 'password'}
            value={valor}
            onChange={(e) => canvia(e.target.value)}
            minLength={minim}
            maxLength={200}
            required
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </Camp>
      <Casella checked={visible} onChange={(e) => setVisible(e.target.checked)}>
        {ensenya}
      </Casella>
    </div>
  )
}

/** No es veu, però el gestor de contrasenyes necessita saber de quin compte és la nova. */
export const UsuariPerAlGestor = ({ usuari }: { usuari: string }) => (
  <input
    className="ub-amagat"
    name="username"
    autoComplete="username"
    value={usuari}
    readOnly
    tabIndex={-1}
    aria-hidden
  />
)

export const hiHasEntrat = ({ persona, qui }: Sessio) =>
  persona ? `Hi has entrat com a ${qui}.` : `Hi has entrat amb el ${qui}.`

export const quan = (data: string, ambHora = false) =>
  new Intl.DateTimeFormat('ca', {
    day: 'numeric',
    month: 'long',
    ...(ambHora && { year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  }).format(new Date(data))
