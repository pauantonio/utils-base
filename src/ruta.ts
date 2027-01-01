type Ruta = { que: 'gestio' | 'convit' } | { que: 'panell'; instancia: string; pagina: string }

/**
 * Si l'adreça és de l'administració. La resta són de l'eina. És en un fitxer a part perquè
 * l'eina ho pugui saber sense carregar cap pantalla d'administració.
 */
export function rutaDeBase(cami: string): Ruta | null {
  const [primer = '', segon, pagina = '', ...resta] = cami.split('/').slice(1)
  if ((primer === 'gestio' || primer === 'convit') && !segon) return { que: primer }
  // Hi ha teclats que posen la primera lletra en majúscula
  if (primer && segon === 'admin' && !resta.some(Boolean))
    return { que: 'panell', instancia: primer.toLowerCase(), pagina }
  return null
}
