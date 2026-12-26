import { useDades } from './crida'
import { Carregant, NoArriba, quan } from './peces'

interface Linia {
  id: number
  qui: string
  que: string
  quan: string
}

/** Qui ha fet què, del més nou al més vell */
export function Registre({ instancia }: { instancia: string }) {
  const { dades, error } = useDades<{ registre: Linia[] }>('registre', instancia)
  if (!dades) return error ? <NoArriba missatge={error.message} /> : <Carregant />
  return (
    <div className="ub-cos">
      <h2>Què ha passat</h2>
      <p className="ub-detall">Els últims cent canvis. S'esborren al cap d'un any.</p>
      {dades.registre.length === 0 ? (
        <p>Encara res.</p>
      ) : (
        <ul className="ut-llista ub-registre">
          {dades.registre.map((linia) => (
            <li key={linia.id}>
              <span>
                <strong>{linia.qui}</strong> {linia.que}
              </span>
              <time className="ub-detall" dateTime={linia.quan}>
                {quan(linia.quan, true)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
