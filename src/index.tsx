import { Convit } from './Convit'
import { Gestio } from './Gestio'
import { Panell, type PropsPanell } from './Panell'

export { paraules, potFer, type Definicio, type Rol } from '../comu/definicio'
export type { InstanciaVista, Sessio } from './crida'
export type { PaginaDelPanell, PropsDePagina } from './Panell'

type Ruta = { que: 'gestio' | 'convit' } | { que: 'panell'; instancia: string; pagina: string }

/** Si l'adreça és de l'administració. La resta són de l'eina. */
export function rutaDeBase(cami: string): Ruta | null {
  const [primer = '', segon, pagina = '', ...resta] = cami.split('/').slice(1)
  if ((primer === 'gestio' || primer === 'convit') && !segon) return { que: primer }
  if (primer && segon === 'admin' && !resta.some(Boolean))
    return { que: 'panell', instancia: primer, pagina }
  return null
}

/** Totes les pantalles d'administració. Es posa quan `rutaDeBase` diu que toca. */
export function Administracio(props: PropsPanell) {
  const ruta = rutaDeBase(window.location.pathname)
  if (ruta?.que === 'gestio') return <Gestio {...props} />
  if (ruta?.que === 'convit') return <Convit {...props} />
  if (ruta?.que === 'panell')
    return <Panell {...props} instancia={ruta.instancia} pagina={ruta.pagina} />
  return null
}
