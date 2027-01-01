import { Convit } from './Convit'
import { Gestio } from './Gestio'
import { Panell, type PropsPanell } from './Panell'
import { rutaDeBase } from './ruta'

export { paraules, potFer, type Definicio, type Rol } from '../comu/definicio'
export type { InstanciaVista, Sessio } from './crida'
export type { PaginaDelPanell, PropsDePagina } from './Panell'
export { rutaDeBase }

/** Totes les pantalles d'administració. Es posa quan `rutaDeBase` diu que toca. */
export function Administracio(props: PropsPanell) {
  const ruta = rutaDeBase(window.location.pathname)
  if (ruta?.que === 'gestio') return <Gestio {...props} />
  if (ruta?.que === 'convit') return <Convit {...props} />
  if (ruta?.que === 'panell')
    return <Panell {...props} instancia={ruta.instancia} pagina={ruta.pagina} />
  return null
}
