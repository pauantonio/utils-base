import { creaBase } from '../servidor/index.js'
import { consulta } from './bd.js'
import { definicio } from './definicio.js'

export const base = creaBase({
  definicio,
  consulta,
  enCrear: ({ id, nom }) =>
    consulta('INSERT INTO cartells (instancia_id, text) VALUES ($1, $2)', [id, `Hola, ${nom}!`]),
})
