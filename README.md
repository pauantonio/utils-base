# @utils/base

L'administració de les eines d'utils.cat que tenen instàncies: diversos casals, diversos esdeveniments… Cada eina en porta la seva còpia i la seva base de dades.

Què hi posa:

- **`/gestio`**: totes les instàncies. Crear-ne, canviar-ne el nom i l'adreça, arxivar-les i esborrar les arxivades.
- **`/<instància>/admin`**: el marc del panell, amb les pàgines «Qui hi entra», «Registre» i «El teu compte».
- **`/convit#…`**: els enllaços per fer un compte o canviar la contrasenya.
- **`/api/base`**: una sola funció de Vercel per a tot això.

L'eina només hi posa com es diu una instància, què porta quan es crea i les seves pàgines.

`npm run dev` engega un exemple sencer, amb una base de dades en memòria: `exemple/`.

## Qui hi entra

Cada instància pot tenir PIN, comptes o totes dues coses.

| Rol | Què pot fer | Com s'hi entra |
|---|---|---|
| Mestre | Tot, a totes les instàncies, i `/gestio` | PIN mestre, o compte mestre |
| Propietat | Tot el d'una instància, també decidir qui hi entra | Compte |
| Administració | Tot, menys decidir qui hi entra | PIN de la instància, o compte |
| Moderació | El que digui l'eina. Si no diu res, el rol no hi és | Compte |

Els comptes no tenen correu. Qui convida passa un enllaç, que serveix un sol cop i caduca al cap de set dies. Una contrasenya oblidada es refà igual.

## Posar-la en una eina

La plantilla, amb `--dades`, ja porta el que hi ha d'haver abans: Neon, Drizzle i `@utils/estil`, que ha de ser la 0.3 o posterior. Cal Node 22.18.

```sh
git submodule add https://github.com/pauantonio/utils-base.git compartit/base
git -C compartit/base checkout v0.2.0
npm install @utils/base
```

**`definicio.ts`** diu com es diu una instància. Les frases ja concorden soles.

```ts
import type { Definicio } from './compartit/base/comu/definicio.js'

export const definicio: Definicio = { nom: 'casal', plural: 'casals', genere: 'm' }
```

**`bd/base.ts`** la lliga amb la base de dades:

```ts
import { creaBase } from '../compartit/base/servidor/index.js'
import { definicio } from '../definicio.js'
import { bd } from './connexio.js'

export const base = creaBase({
  definicio,
  consulta: (text, valors) => bd.$client.query(text, valors),
  // Què porta una instància nova. Si falla, no es crea.
  enCrear: ({ id }) => bd.insert(preus).values({ instancia: id }),
})
```

**`api/base.ts`**:

```ts
import { base } from '../bd/base.js'

export const { GET, POST } = base
```

> El servidor s'importa sempre amb la ruta, `../compartit/base/servidor/index.js`, i no com a `@utils/base/…`. Amb el nom del paquet funcionaria en local, però a Vercel no: hi compila el TypeScript a `.js`, i el paquet continuaria buscant el `.ts`.

**`src/main.tsx`**:

```tsx
import '@utils/estil/estil.css'
import '@utils/base/base.css'
import { Administracio, rutaDeBase } from '@utils/base'

rutaDeBase(location.pathname) ? (
  <Administracio
    definicio={definicio}
    eina="casal"
    obre="Obre la calculadora"
    enCrear="Els preus són d'exemple."
    pagines={[{ adreca: '', nom: 'Preus', rol: 'administracio', Contingut: Preus }]}
  />
) : (
  <App />
)
```

Perquè qui només fa servir l'eina no es baixi l'administració, posa cada part en un fitxer i tria amb `rutaDeBase`, que també és a `@utils/base/ruta` sense cap pantalla:

```tsx
import { rutaDeBase } from '@utils/base/ruta'

void (rutaDeBase(location.pathname) ? import('./administracio') : import('./eina'))
```

A `vite.config`, `resolve: { dedupe: ['react', 'react-dom'] }` evita que, si l'eina va amb un React més vell que el d'aquest repositori, n'hi hagi dos alhora.

**`vercel.json`**: les adreces són de la pàgina, no fitxers.

```json
"rewrites": [{ "source": "/((?!api/).*)", "destination": "/index.html" }]
```

**`package.json`**: les taules de la base van abans que les de l'eina, que hi fan referència.

```json
"desplega": "node compartit/base/scripts/migra.mjs && drizzle-kit migrate && npm run build"
```

A Vercel hi ha d'haver `PIN_MESTRE` el primer cop que es desplega. Després es canvia a `/gestio`, i la variable es pot esborrar. Si la previsualització no té una branca pròpia de la base de dades, `migra.mjs --nomes-produccio`.

## Les pàgines del panell

Cadascuna és un component que rep la instància i qui hi ha entrat. La base hi posa la barra, el títol i les pestanyes, i la pàgina, el contingut:

```tsx
function Preus({ instancia, sessio }: PropsDePagina) {
  return (
    <main className="ub-cos">
      <h2 className="ut-seccio">Preus</h2>
      …
    </main>
  )
}
```

També rep `recarrega`, per cridar-la quan la pàgina ha canviat el nom de la instància o quan una funció de l'eina respon 401: si la sessió ha caducat, surt la pantalla d'entrar.

`ub-cos` és la columna i `ub-formulari`, l'amplada dels formularis. La resta són peces d'`utils-estil`.

## A les funcions de l'eina

```ts
// El que veu tothom. Una instància arxivada només la veu qui és mestre. Si en la teva eina n'ha
// de quedar alguna cosa a la vista, digues quina a `definicio.arxivada`, i la gestió ho explicarà.
const instancia = await base.visible(request, adreca)
if (instancia instanceof Response) return instancia

// El que és del panell: el rol mínim
const acces = await base.exigeix(request, adreca, 'administracio')
if (acces instanceof Response) return acces
await base.apunta(acces, 'ha desat els preus')
```

Si el nom de la instància també és el títol que veu tothom, no el desis dos cops: llegeix `instancia.nom`, i que la pàgina el canviï amb `canviaNom`.

```ts
const dolent = await base.canviaNom(acces, cos.titol)
if (dolent) return dolent
```

El `rol` d'una pàgina només l'amaga. Qui ho impedeix de debò és `exigeix`, i ha de ser a cada funció que llegeixi o canviï res del panell.

Les taules de l'eina es lliguen a `base.instancies (id)`, sempre amb `onDelete: 'cascade'`: esborrar una instància ho ha d'esborrar tot. Amb Drizzle, a l'esquema i **sense exportar-la**, perquè les migracions de l'eina no la vulguin crear:

```ts
const instancies = pgSchema('base').table('instancies', { id: integer().primaryKey() })

export const preus = pgTable('preus', {
  instancia: integer().primaryKey().references(() => instancies.id, { onDelete: 'cascade' }),
})
```

## Com està protegit

- Els PIN i les contrasenyes es xifren amb scrypt. De les sessions i els enllaços només se'n desa l'empremta.
- La sessió va en una galeta que el codi de la pàgina no pot llegir, i dura un mes des de l'última visita.
- Deu intents dolents cada quart d'hora, per instància o per compte. Compten encara que després s'encerti.
- Els canvis només s'accepten si surten de la mateixa adreça: ni tan sols un altre subdomini d'utils.cat no en pot fer.
- El rol es mira a cada petició: treure algú té efecte a l'instant.
- Quan algú deixa de tenir la propietat, els enllaços que havia fet deixen de valdre.
- La propietat d'una instància no pot refer la contrasenya de qui també entra a altres llocs, encara que n'hagués fet l'enllaç abans.

**PIN mestre perdut:** a Neon, `DELETE FROM base.mestre`, posa `PIN_MESTRE` a Vercel i torna a desplegar.

## Dades personals

Desa el nom, el nom d'usuari i la contrasenya xifrada de qui té compte. Quan algú perd l'últim accés, el compte s'esborra. El registre guarda el nom i què ha fet durant un any. L'eina ho ha de dir a `utils.cat/dades`.

## Canviar-la

`npm run lint`, `npm run tipus`, `npm run prova` i `npm run build`.

- Les taules canvien amb un fitxer nou a `migracions/`. Els que ja hi són no es toquen: hi ha eines que ja els han passat.
- Una acció nova va a `servidor/index.ts` amb el rol mínim. `proves/permisos.test.ts` ja comprova que no hi passi ningú més.
- Cada versió és una etiqueta. Mentre sigui 0.x, el número del mig canvia quan alguna cosa es pot trencar.

Aquest repositori és públic: no s'hi posa mai cap secret.
