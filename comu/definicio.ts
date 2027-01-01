/** Com es diu una instància i qui hi pot fer què. Ho comparteixen el servidor i les pantalles. */
export interface Definicio {
  /** En minúscula i en singular: «casal», «votació» */
  nom: string
  plural: string
  genere: 'm' | 'f'
  /** Només si la regla de l'article falla: «l'illa», «la hiena» */
  elisio?: boolean
  /** Adreces que l'eina fa servir i que no poden ser d'una instància */
  reservades?: string[]
  /** Què pot fer qui modera. Sense això, l'eina no té aquest rol. */
  moderacio?: string
  /** Què en veu la gent quan està arxivada. Sense això, res: l'eina la tanca amb `visible`. */
  arxivada?: string
}

export type Rol = 'propietat' | 'administracio' | 'moderacio'

export const NOM_ROL: Record<Rol, string> = {
  propietat: 'Propietat',
  administracio: 'Administració',
  moderacio: 'Moderació',
}

const RANG = { moderacio: 1, administracio: 2, propietat: 3, mestre: 4 }
export const potFer = (te: Rol | 'mestre' | null, cal: Rol | 'mestre') =>
  te !== null && RANG[te] >= RANG[cal]

export const rolsDe = (definicio: Definicio): Rol[] =>
  definicio.moderacio ? ['propietat', 'administracio', 'moderacio'] : ['propietat', 'administracio']

export const RESERVADES = ['admin', 'api', 'assets', 'convit', 'gestio', 'login']
export const MAX_ADRECA = 30
export const MAX_NOM = 80
export const MIN_CONTRASENYA = 10
export const MIN_PIN_MESTRE = 8

/** Una adreça a partir d'un nom: «Casal de Muntanya» → casal-de-muntanya */
export const aAdreca = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f·]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, MAX_ADRECA)
    .replace(/-+$/, '')

/** Les paraules que canvien segons com es digui la instància */
export function paraules({ nom, plural, genere, elisio }: Definicio) {
  const dona = genere === 'f'
  const vocal = /^h?[aeiouàèéíòóú]/i.test(nom)
  // En femení, davant de i o u àtones no s'apostrofa: «la inscripció»
  const apostrofa = elisio ?? (vocal && !(dona && /^h?[iu]/i.test(nom)))
  const g = (masculi: string, femeni: string) => (dona ? femeni : masculi)
  return {
    /** Tria segons el gènere */
    g,
    nom,
    plural,
    el: apostrofa ? `l'${nom}` : `${g('el', 'la')} ${nom}`,
    del: apostrofa ? `de l'${nom}` : `${g('del', 'de la')} ${nom}`,
    al: apostrofa ? `a l'${nom}` : `${g('al', 'a la')} ${nom}`,
    aquest: `${g('aquest', 'aquesta')} ${nom}`,
    tots: `${g('tots els', 'totes les')} ${plural}`,
    nou: `${nom} ${g('nou', 'nova')}`,
    un: `${g('un', 'una')} ${nom}`,
    altre: `${g('un altre', 'una altra')} ${nom}`,
  }
}
export type Paraules = ReturnType<typeof paraules>

export const majuscula = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
