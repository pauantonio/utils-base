import { Avis, Boto, Camp, Casella, Signatura } from '@utils/estil'
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import type { Sessio } from './crida'

/** Una pàgina amb títol a dalt i la signatura a baix */
export function Pagina({
  titol,
  enllacos,
  detall,
  eina,
  children,
}: {
  titol: string
  enllacos?: ReactNode
  detall?: ReactNode
  eina: string
  children: ReactNode
}) {
  useEffect(() => {
    document.title = `${titol} · utils/${eina}`
  }, [titol, eina])
  return (
    <div className="ub-pagina">
      <header className="ub-cap">
        {enllacos && <nav className="ub-enllacos">{enllacos}</nav>}
        <h1 className="ut-nom">{titol}</h1>
        {detall && <p className="ub-detall">{detall}</p>}
      </header>
      {children}
      <footer className="ub-peu">
        <Signatura eina={eina} />
      </footer>
    </div>
  )
}

export const Carregant = () => <div className="ub-carregant" role="status" aria-label="Carregant" />

export function NoArriba({ missatge }: { missatge: string }) {
  return (
    <div className="ub-cos">
      <Avis error>{missatge}</Avis>
      <Boto onClick={() => window.location.reload()}>Torna-ho a provar</Boto>
    </div>
  )
}

/** Un botó que sembla un enllaç, per a les accions petites d'una fila */
export const Accio = (props: ComponentProps<'button'>) => (
  <button type="button" {...props} className="ub-accio" />
)

/** El que acaba de passar. Pot portar un PIN o un enllaç que no es tornaran a veure. */
export function Nota({ error, children }: { error?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Sense tornar-ho: en alguns navegadors és una promesa, i React hi espera una funció
    void ref.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div
      ref={ref}
      className={`ut-avis ub-nota${error ? ' ut-avis--error' : ''}`}
      role={error ? 'alert' : 'status'}
    >
      {children}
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
          ref={camp}
          readOnly
          value={adreca}
          aria-label={`Enllaç per a ${nom}`}
          onFocus={(e) => e.target.select()}
        />
        <Boto onClick={copia}>{copiat ? 'Copiat' : "Copia'l"}</Boto>
      </div>
    </>
  )
}

/** Escapada i un clic a fora el tanquen, com qualsevol resposta que no canvia res */
export function Dialeg({
  titol,
  tanca,
  accions,
  children,
}: {
  titol: string
  tanca: () => void
  /** La primera rep el focus: ha de ser la que no fa res */
  accions: ReactNode
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitol = useId()
  useEffect(() => {
    const dialeg = ref.current
    dialeg?.showModal()
    return () => dialeg?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="ub-dialeg"
      aria-labelledby={idTitol}
      onCancel={(e) => {
        e.preventDefault()
        tanca()
      }}
      onMouseDown={(e) => e.target === ref.current && tanca()}
    >
      <div className="ub-dialeg__dins">
        <h2 id={idTitol} className="ut-nom">
          {titol}
        </h2>
        {children}
        <div className="ub-dialeg__accions">{accions}</div>
      </div>
    </dialog>
  )
}

export function Confirma({
  titol,
  si,
  enviant,
  error,
  confirma,
  tanca,
  children,
}: {
  titol: string
  si: string
  enviant: boolean
  error: string
  confirma: () => void
  tanca: () => void
  children: ReactNode
}) {
  return (
    <Dialeg
      titol={titol}
      tanca={tanca}
      accions={
        <>
          <Boto segon onClick={tanca}>
            Deixa-ho
          </Boto>
          <Boto onClick={confirma} disabled={enviant}>
            {si}
          </Boto>
        </>
      }
    >
      {children}
      {error && <Avis error>{error}</Avis>}
    </Dialeg>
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
