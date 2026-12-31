import { useDades } from './crida'
import { Carregant, NoArriba, Seccio, quan } from './peces'

interface Linia {
  id: number
  qui: string
  que: string
  quan: string
}

/** Qui ha fet què, del més nou al més vell */
export function Registre({ instancia }: { instancia: string }) {
  const { dades, error } = useDades<{ registre: Linia[] }>('registre', instancia)
  if (!dades)
    return error ? (
      <main className="ub-cos">
        <NoArriba missatge={error.message} />
      </main>
    ) : (
      <Carregant />
    )
  return (
    <main className="ub-cos">
      <Seccio titol="Què ha passat" detall="Els últims cent canvis. S'esborren al cap d'un any.">
        {dades.registre.length === 0 ? (
          <p>Encara res.</p>
        ) : (
          <ul className="ut-llista ut-llista--tancada">
            {dades.registre.map((linia) => (
              <li key={linia.id} className="ut-fila">
                <div className="ut-fila__text">
                  <p>
                    <strong>{linia.qui}</strong> {linia.que}
                  </p>
                  <time className="ut-detall" dateTime={linia.quan}>
                    {quan(linia.quan, true)}
                  </time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Seccio>
    </main>
  )
}
