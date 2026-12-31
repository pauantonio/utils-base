import '@utils/estil/estil.css'
import '../../src/base.css'
import { Avis, Boto, Camp, Casella } from '@utils/estil'
import { StrictMode, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Administracio,
  potFer,
  rutaDeBase,
  type PaginaDelPanell,
  type PropsDePagina,
} from '../../src/index'
import { definicio } from '../definicio'

interface Dades {
  nom: string
  text: string
  obert: boolean
}
const api = async (adreca: string, cos?: object): Promise<Dades> => {
  const resposta = await fetch(`/api/cartell?instancia=${encodeURIComponent(adreca)}`, {
    method: cos ? 'POST' : 'GET',
    body: cos && JSON.stringify(cos),
  })
  const dades = await resposta.json()
  if (!resposta.ok) throw new Error(dades.error)
  return dades
}

function useCartell(adreca: string) {
  const [dades, setDades] = useState<Dades>()
  const [error, setError] = useState('')
  useEffect(() => {
    api(adreca).then(setDades, (e: Error) => setError(e.message))
  }, [adreca])
  return { dades, setDades, error, setError }
}

/** El que veu tothom */
function Cartell({ adreca }: { adreca: string }) {
  const { dades, error } = useCartell(adreca)
  return (
    <div className="ub-pagina">
      <main className="ub-sola">
        <h1 className="ut-titol">
          {error || (dades && (dades.obert ? dades.text : 'Ara és tancat'))}
        </h1>
        {dades && <p className="ut-detall">{dades.nom}</p>}
      </main>
    </div>
  )
}

/** Una pàgina del panell: l'escriu l'eina, i la base hi posa el marc */
function EditaCartell({ instancia, sessio }: PropsDePagina) {
  const { dades, setDades, error, setError } = useCartell(instancia.adreca)
  const [fet, setFet] = useState(false)
  if (!dades)
    return (
      <main className="ub-cos">
        <p>{error || 'Un moment…'}</p>
      </main>
    )

  const desa = (cos: object) =>
    api(instancia.adreca, cos).then(
      () => {
        setFet(true)
        setError('')
      },
      (e: Error) => setError(e.message),
    )
  return (
    <main className="ub-cos">
      <h2 className="ut-seccio">El cartell</h2>
      {error ? <Avis error>{error}</Avis> : fet && <Avis>Desat.</Avis>}
      <Casella
        checked={dades.obert}
        onChange={(e) => {
          setDades({ ...dades, obert: e.target.checked })
          void desa({ obert: e.target.checked })
        }}
      >
        El veu tothom
      </Casella>
      {potFer(sessio.rol, 'administracio') && (
        <form
          className="ub-formulari"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void desa({ text: dades.text })
          }}
        >
          <Camp etiqueta="Què hi diu">
            {(camp) => (
              <input
                {...camp}
                value={dades.text}
                onChange={(e) => setDades({ ...dades, text: e.target.value })}
                maxLength={200}
                required
              />
            )}
          </Camp>
          <Boto type="submit">Desa</Boto>
        </form>
      )}
    </main>
  )
}

const pagines: PaginaDelPanell[] = [
  { adreca: '', nom: 'Cartell', rol: 'moderacio', Contingut: EditaCartell },
]

const cami = window.location.pathname
const adreca = decodeURIComponent(cami.split('/')[1])

createRoot(document.getElementById('arrel')!).render(
  <StrictMode>
    {rutaDeBase(cami) ? (
      <Administracio
        definicio={definicio}
        eina="exemple"
        obre="Mira el cartell"
        enCrear="El cartell és d'exemple."
        pagines={pagines}
      />
    ) : adreca ? (
      <Cartell adreca={adreca} />
    ) : (
      <div className="ub-pagina">
        <main className="ub-sola">
          <h1 className="ut-titol">utils-base</h1>
          <p>
            Comença per <a href="/gestio">la gestió</a>. El PIN mestre és «mestre-de-prova».
          </p>
        </main>
      </div>
    )}
  </StrictMode>,
)
