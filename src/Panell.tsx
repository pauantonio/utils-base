import type { ComponentType } from 'react'
import { majuscula, paraules, potFer, type Rol } from '../comu/definicio'
import { Acces } from './Acces'
import { Compte } from './Compte'
import { fes, missatgeDe, useDades, type Estat, type InstanciaVista, type Sessio } from './crida'
import { Entrada } from './Entrada'
import type { PropsGestio } from './Gestio'
import { Accio, Carregant, NoArriba, Pagina, hiHasEntrat } from './peces'
import { Registre } from './Registre'

export interface PropsDePagina {
  instancia: InstanciaVista
  sessio: Sessio & { rol: Rol | 'mestre' }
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
      >
        {error.estat === 404 ? (
          <div className="ub-cos">
            <p>Revisa l'enllaç: potser hi falta o hi sobra alguna lletra.</p>
          </div>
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
      <Pagina titol={instancia.nom} eina={eina}>
        <div className="ub-cos">
          {instancia.arxivada && <p>{arxivada}</p>}
          <Entrada
            instancia={instancia.adreca}
            pin={estat.pin || instancia.arxivada}
            comptes={estat.comptes}
            etiquetaPin={instancia.arxivada ? 'PIN mestre' : `PIN ${p.del}`}
            fet={recarrega}
          />
          {!instancia.arxivada && <a href={`/${instancia.adreca}`}>{obre}</a>}
        </div>
      </Pagina>
    )

  const surt = (
    <Accio onClick={() => void fes('surt').then(recarrega, (e) => alert(missatgeDe(e)))}>
      Surt
    </Accio>
  )
  const { rol } = sessio
  if (!rol)
    return (
      <Pagina titol={instancia.nom} eina={eina} enllacos={surt}>
        <div className="ub-cos">
          <p>
            {instancia.arxivada
              ? arxivada
              : `Has entrat com a ${sessio.qui}, però aquest compte no té accés a ${p.aquest}.`}
          </p>
          {sessio.persona && (
            <a href="/gestio">
              Mira {p.g('els teus', 'les teves')} {p.plural}
            </a>
          )}
        </div>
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
          {!instancia.arxivada && <a href={`/${instancia.adreca}`}>{obre}</a>}
          {rol === 'mestre' && <a href="/gestio">{majuscula(p.tots)}</a>}
          {surt}
        </>
      }
      detall={
        instancia.arxivada
          ? `${p.g('Arxivat', 'Arxivada')}: només ${p.g('el', 'la')} veu qui és mestre.`
          : hiHasEntrat(sessio)
      }
    >
      {pestanyes.length > 1 && (
        <nav className="ub-pestanyes" aria-label="Panell">
          {pestanyes.map(({ adreca: on, nom }) => (
            <a
              key={on}
              href={`/${instancia.adreca}/admin${on && `/${on}`}`}
              aria-current={on === adrecaActual ? 'page' : undefined}
            >
              <span className={on === adrecaActual ? 'ut-marcat' : undefined}>{nom}</span>
            </a>
          ))}
        </nav>
      )}
      {enCompte && sessio.persona ? (
        <div className="ub-cos">
          <Compte persona={sessio.persona} />
        </div>
      ) : mostrada && 'Contingut' in mostrada ? (
        <mostrada.Contingut instancia={instancia} sessio={{ ...sessio, rol }} />
      ) : mostrada?.adreca === 'acces' ? (
        <Acces definicio={definicio} instancia={instancia.adreca} />
      ) : mostrada?.adreca === 'registre' ? (
        <Registre instancia={instancia.adreca} />
      ) : (
        <div className="ub-cos">
          <p>Aquesta pàgina no hi és, o no la pots veure.</p>
        </div>
      )}
    </Pagina>
  )
}
