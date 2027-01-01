import { describe, expect, it } from 'vitest'
import { aAdreca, paraules, potFer } from '../comu/definicio'
import { rutaDeBase } from '../src/ruta'

describe('les paraules', () => {
  const de = (nom: string, genere: 'm' | 'f', elisio?: boolean) => {
    const { el, del, al, aquest, nou, altre } = paraules({ nom, plural: nom, genere, elisio })
    return [el, del, al, aquest, nou, altre].join(' | ')
  }
  it('concorden', () => {
    expect(de('casal', 'm')).toBe(
      'el casal | del casal | al casal | aquest casal | casal nou | un altre casal',
    )
    expect(de('votació', 'f')).toBe(
      'la votació | de la votació | a la votació | aquesta votació | votació nova | una altra votació',
    )
    expect(de('esdeveniment', 'm')).toContain("l'esdeveniment | de l'esdeveniment | a l'")
    expect(de('activitat', 'f')).toContain("l'activitat")
    expect(de('hort', 'm')).toContain("l'hort")
    expect(de('inscripció', 'f')).toContain('la inscripció')
    expect(de('illa', 'f', true)).toContain("l'illa")
  })
})

it('una adreça surt del nom', () => {
  expect(aAdreca('Casal de Muntanya')).toBe('casal-de-muntanya')
  expect(aAdreca('  2027: Col·legi «Flor» ')).toBe('collegi-flor')
  expect(aAdreca('a'.repeat(29) + ' b')).toBe('a'.repeat(29))
})

it('els rols van de més a menys', () => {
  expect(potFer('mestre', 'propietat')).toBe(true)
  expect(potFer('administracio', 'propietat')).toBe(false)
  expect(potFer('administracio', 'moderacio')).toBe(true)
  expect(potFer(null, 'moderacio')).toBe(false)
})

it("distingeix les adreces de l'administració de les de l'eina", () => {
  expect(rutaDeBase('/gestio')).toEqual({ que: 'gestio' })
  expect(rutaDeBase('/convit/')).toEqual({ que: 'convit' })
  expect(rutaDeBase('/Mar/admin')).toEqual({ que: 'panell', instancia: 'mar', pagina: '' })
  expect(rutaDeBase('/mar/admin/acces')).toMatchObject({ pagina: 'acces' })
  for (const una of ['/', '/mar', '/admin', '/mar/altra', '/mar/admin/acces/x'])
    expect(rutaDeBase(una), una).toBeNull()
})
