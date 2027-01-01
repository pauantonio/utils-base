import { Marcat } from '@utils/estil'
import { useLayoutEffect, useRef, type ComponentType } from 'react'
import { majuscula, paraules, potFer, type Rol } from '../comu/definicio'
import { Acces } from './Acces'
import { Compte } from './Compte'
import { useDades, type Estat, type InstanciaVista, type Sessio } from './crida'
import { Entrada } from './Entrada'
import type { PropsGestio } from './Gestio'
import { Carregant, NoArriba, Pagina, Surt, hiHasEntrat } from './peces'
import { Registre } from './Registre'

export interface PropsDePagina {
  instancia: InstanciaVista
  sessio: Sessio & { rol: Rol | 'mestre' }
  /**
   * Torna a llegir qui hi ha entrat i el nom de la instància, sense treure la pàgina. Per a quan
   * el nom ha canviat o una funció de l'eina respon 401: llavors surt la pantalla d'entrar.
   */
  recarrega: () => Promise<void>
}

/** Una pàgina del panell que posa l'eina */
export interface PaginaDelPanell {
  /** Va darrere de /<instància>/admin/. La primera pot ser buida. */
  adreca: string
  nom: string
  /** El rol mínim. Amaga la pàgina; el servidor ho ha de tornar a mirar. */
  rol: Rol
  Contingut: ComponentType<PropsDePagina>
}

export interface PropsPanell extends PropsGestio {
  pagines: PaginaDelPanell[]
}

const PROPIES = [
  { adreca: 'acces', nom: 'Qui hi entra', rol: 'propietat' },
  { adreca: 'registre', nom: 'Registre', rol: 'propietat' },
] as const

const enllac = (href: string, nom: string) => (
  <a className="ut-enllac" href={href}>
    {nom}
  </a>
)

function Pestanyes({ totes }: { totes: { href: string; nom: string; actual: boolean }[] }) {
  const ref = useRef<HTMLElement>(null)
  // Cada pestanya torna a carregar la pàgina: al mòbil, la d'ara podria quedar fora de la vista
  useLayoutEffect(() => {
    ref.current
      ?.querySelector('[aria-current]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [])
  return (
    <nav className="ut-pestanyes" aria-label="Panell" ref={ref}>
      {totes.map(({ href, nom, actual }) => (
        <a key={href} href={href} aria-current={actual ? 'page' : undefined}>
          {actual ? <Marcat>{nom}</Marcat> : nom}
        </a>
      ))}
    </nav>
  )
}

/** /<instància>/admin: el marc. Les pàgines d'accés, registre i compte són les mateixes a totes les eines. */
export function Panell({
  definicio,
  eina,
  obre,
  pagines,
  instancia: adreca,
  pagina,
}: PropsPanell & { instancia: string; pagina: string }) {
  const p = paraules(definicio)
  const { dades: estat, error, recarrega } = useDades<Estat>('estat', adreca)

  if (!estat)
    return error ? (
      <Pagina
        titol={error.estat === 404 ? `${majuscula(p.aquest)} no hi és` : 'No ha anat bé'}
        eina={eina}
        sola
      >
        {error.estat === 404 ? (
          <p>Revisa l'enllaç: potser hi falta o hi sobra alguna lletra.</p>
        ) : (
          <NoArriba missatge={error.message} />
        )}
      </Pagina>
    ) : (
      <Carregant />
    )

  const instancia = estat.instancia!
  const { sessio } = estat
  const arxivada = `${majuscula(p.aquest)} està ${p.g('arxivat', 'arxivada')}. Només hi pot entrar qui és mestre.`

  if (!sessio)
    return (
      <Pagina titol={instancia.nom} eina={eina} sola>
        {instancia.arxivada && <p>{arxivada}</p>}
        <Entrada
          instancia={instancia.adreca}
          pin={estat.pin || instancia.arxivada}
          comptes={estat.comptes}
          etiquetaPin={instancia.arxivada ? 'PIN mestre' : `PIN ${p.del}`}
          fet={recarrega}
        />
        {!instancia.arxivada && enllac(`/${instancia.adreca}`, obre)}
      </Pagina>
    )

  const surt = <Surt fet={recarrega} />
  const { rol } = sessio
  if (!rol)
    return (
      <Pagina titol={instancia.nom} eina={eina} enllacos={surt} sola>
        <p>
          {instancia.arxivada
            ? arxivada
            : `Has entrat com a ${sessio.qui}, però aquest compte no té accés a ${p.aquest}.`}
        </p>
        {sessio.persona && enllac('/gestio', `Mira ${p.g('els teus', 'les teves')} ${p.plural}`)}
      </Pagina>
    )

  const visibles = [...pagines, ...PROPIES].filter((una) => potFer(rol, una.rol))
  const compte = sessio.persona && { adreca: 'compte', nom: 'El teu compte' }
  const pestanyes = [...visibles, ...(compte ? [compte] : [])]
  const enCompte = compte?.adreca === pagina
  const actual = visibles.find((una) => una.adreca === pagina)
  // Sense dir-ne cap, la primera que pugui veure
  const mostrada = actual ?? (pagina === '' ? visibles[0] : undefined)
  const adrecaActual = enCompte ? 'compte' : mostrada?.adreca

  return (
    <Pagina
      titol={instancia.nom}
      eina={eina}
      enllacos={
        <>
          {(!instancia.arxivada || definicio.arxivada) && enllac(`/${instancia.adreca}`, obre)}
          {rol === 'mestre' && enllac('/gestio', majuscula(p.tots))}
          {surt}
        </>
      }
      detall={
        instancia.arxivada
          ? `${p.g('Arxivat', 'Arxivada')}: només ${definicio.arxivada ? 'hi entra' : `${p.g('el', 'la')} veu`} qui és mestre.`
          : hiHasEntrat(sessio)
      }
    >
      {pestanyes.length > 1 && (
        <Pestanyes
          totes={pestanyes.map(({ adreca: on, nom }) => ({
            href: `/${instancia.adreca}/admin${on && `/${on}`}`,
            nom,
            actual: on === adrecaActual,
          }))}
        />
      )}
      {enCompte && sessio.persona ? (
        <main className="ub-cos">
          <Compte persona={sessio.persona} />
        </main>
      ) : mostrada && 'Contingut' in mostrada ? (
        <mostrada.Contingut
          instancia={instancia}
          sessio={{ ...sessio, rol }}
          recarrega={recarrega}
        />
      ) : mostrada?.adreca === 'acces' ? (
        <Acces definicio={definicio} instancia={instancia.adreca} />
      ) : mostrada?.adreca === 'registre' ? (
        <Registre instancia={instancia.adreca} />
      ) : (
        <main className="ub-cos">
          <p>Aquesta pàgina no hi és, o no la pots veure.</p>
        </main>
      )}
    </Pagina>
  )
}
