import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import elementCatalog from '../../src/data/elements.json'
import substanceCatalog from '../../src/data/substances.json'
import { byFormula, formatFormula, matchingSubstances, parseFormula, suggestions } from '../../src/chemistry/formula'
import { balanceEquation, findReactions, parseTerm, reactions } from '../../src/chemistry/equation'
import { AVOGADRO, convertAmount, massDetails, numeric, stoichiometry } from '../../src/chemistry/calculations'

describe('формулы', () => {
  it.each([
    ['H2O', { H: 2, O: 1 }],
    ['CO2', { C: 1, O: 2 }],
    ['NaCl', { Na: 1, Cl: 1 }],
    ['Ca(OH)2', { Ca: 1, O: 2, H: 2 }],
    ['Al2(SO4)3', { Al: 2, S: 3, O: 12 }],
    ['H₂O', { H: 2, O: 1 }],
    ['Fe2O3', { Fe: 2, O: 3 }],
    ['Ca((OH)2)3', { Ca: 1, O: 6, H: 6 }],
    ['CH3COOH', { C: 2, H: 4, O: 2 }],
  ])('разбирает %s', (input, composition) => expect(parseFormula(input).composition).toEqual(composition))
  it.each(['Xx2', 'Li2O', 'H0', 'H-2', 'Ca(OH', '', 'h2O', 'H2O)', '(H1000)90', 'Ca()', 'SO4^2-', 'CuSO4·5H2O'])(
    'отклоняет %s', input => expect(() => parseFormula(input)).toThrow())
  it('сохраняет коэффициенты и форматирует индексы', () => {
    expect(formatFormula('12H20 + 2O2 → H2O')).toBe('12H₂₀ + 2O₂ → H₂O')
  })
  it('предлагает формулы с точным набором элементов', () => {
    expect(suggestions({ H: 1, O: 1 }).map(s => s.formula)).toEqual(['H2O', 'H2O2'])
  })
  it('возвращает несколько веществ с одинаковым составом', () => {
    expect(matchingSubstances({ C: 2, H: 6, O: 1 }).map(s => s.formula)).toEqual(['C2H5OH', 'CH3OCH3'])
  })
})

const molar = (formula: string) => massDetails(parseFormula(formula).composition).molarMass
describe('химический калькулятор', () => {
  it.each([['H2O', 18.015], ['CO2', 44.009], ['O2', 31.998], ['NaCl', 58.440], ['CaCO3', 100.086], ['Al2(SO4)3', 342.132]])(
    '%s ≈ %d г/моль', (formula, expected) => expect(molar(formula)).toBeCloseTo(expected, 2))
  it('переводит граммы с десятичной запятой в моли', () => {
    expect(convertAmount({ kind: 'mass', unit: 'г', value: '36,03' }, molar('H2O')).moles).toBeCloseTo(2, 12)
  })
  it('переводит моли в граммы и частицы', () => {
    const result = convertAmount({ kind: 'moles', unit: 'моль', value: '2' }, molar('H2O'))
    expect(result.grams).toBeCloseTo(36.03, 12)
    expect(result.particles / 2).toBe(AVOGADRO)
  })
  it('переводит частицы обратно в моли', () => {
    expect(convertAmount({ kind: 'particles', unit: 'частиц', value: '6.02214076e23' }, molar('H2O')).moles).toBe(1)
  })
  it.each([['масса', 'mass', 'мг', '0'], ['масса', 'mass', 'кг', '0'], ['количество', 'moles', 'кмоль', '0']] as const)(
    'учитывает нулевое значение (%s, %s, %s)', (_, kind, unit, value) =>
      expect(convertAmount({ kind, unit, value }, molar('H2O')).moles).toBe(0))
  it('переводит миллиграммы и миллимоли без промежуточного округления', () => {
    const first = convertAmount({ kind: 'mass', unit: 'мг', value: '36030' }, molar('H2O'))
    const second = convertAmount({ kind: 'moles', unit: 'ммоль', value: '2000' }, molar('H2O'))
    expect(first.moles).toBeCloseTo(second.moles, 12)
  })
  it('вычисляет массовые доли', () => {
    const { rows } = massDetails(parseFormula('H2O').composition)
    expect(rows[0].percent).toBeCloseTo(11.19, 2)
    expect(rows.reduce((sum, row) => sum + row.percent, 0)).toBeCloseTo(100, 12)
  })
  it.each(['-2', 'Infinity', 'NaN', '1e500', '1e-500', '', '0x10'])('отклоняет число %s', value => {
    expect(() => numeric(value)).toThrow()
  })
})

describe('балансировка', () => {
  it.each([
    ['H2 + O2 -> H2O', [2, 1, 2]], ['Fe+O2=Fe2O3', [4, 3, 2]], ['Al + O2 → Al2O3', [4, 3, 2]],
    ['CaCO3 -> CaO + CO2', [1, 1, 1]], ['HCl + NaOH -> NaCl + H2O', [1, 1, 1, 1]],
    ['Ca(OH)2 + HCl -> CaCl2 + H2O', [1, 2, 1, 2]], ['2H2 + O2 -> 2H2O', [2, 1, 2]],
    ['10H2 + 5O2 -> 10H2O', [2, 1, 2]],
  ])('балансирует %s', (input, expected) => {
    const balanced = balanceEquation(input)
    expect([...balanced.left, ...balanced.right].map(t => t.coefficient)).toEqual(expected)
    expect(balanced.count.every(row => row.left === row.right)).toBe(true)
  })
  it.each(['H2 + O2 -> HCl', 'Li2 + O2 -> Li2O', 'H2 ->', 'H2 + O2 -> H2O + H2O2'])('диагностирует %s', input => {
    expect(() => balanceEquation(input)).toThrow()
  })
  it('ищет реагенты в любом порядке и допускает несколько продуктов', () => {
    expect(findReactions(['O2', 'C'].map(parseTerm)).map(r => r.products)).toEqual([['CO2'], ['CO']])
  })
  it('различает математику и наличие записи в базе', () => {
    expect(balanceEquation('C + 2H2 → CH4').known).toBe(false)
    expect(balanceEquation('H2 + O2 → H2O').known).toBe(true)
  })
})

const water = balanceEquation('H2+O2->H2O')
const moles = (value: string) => ({ kind: 'moles', unit: 'моль', value } as const)
describe('стехиометрия', () => {
  it('рассчитывает от реагента', () => {
    expect(stoichiometry(water, { 0: moles('2') }, false).rows.map(r => r.moles)).toEqual([2, 1, 2])
  })
  it('рассчитывает от продукта', () => {
    expect(stoichiometry(water, { 2: moles('6') }, false).rows.map(r => r.moles)).toEqual([6, 3, 6])
  })
  it('находит лимитирующий реагент, остаток и сохраняет массу', () => {
    const result = stoichiometry(water, { 0: moles('2'), 1: moles('3') }, true)
    expect(result.limiters).toEqual([0])
    expect(result.rows[1].remainder).toBe(2)
    expect(result.rows[2].grams).toBeCloseTo(36.03, 12)
    expect(result.massBalanced).toBe(true)
  })
  it('находит совместно лимитирующие реагенты', () => {
    expect(stoichiometry(water, { 0: moles('2'), 1: moles('1') }, true).limiters).toEqual([0, 1])
  })
  it('учитывает нулевое количество реагента', () => {
    const result = stoichiometry(water, { 0: moles('0'), 1: moles('1') }, true)
    expect(result.rows[2].moles).toBe(0)
    expect(result.rows[1].remainder).toBe(1)
    expect(result.massBalanced).toBe(true)
  })
  it('требует количества всех реагентов', () => {
    expect(() => stoichiometry(water, { 0: moles('2') }, true)).toThrow()
  })
})

describe('целостность справочников', () => {
  it('сохраняет заданные порядок, номера, цвета и спрайты', () => {
    const symbols = 'H He C N O F Na Mg Al Si P S Cl K Ca Fe Cu Zn Br Ag I Ba Pt Au Pb'.split(' ')
    const numbers = [1, 2, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 19, 20, 26, 29, 30, 35, 47, 53, 56, 78, 79, 82]
    const colors = 'e6e6e6 f0f8ff 2e2e2e c9d6df ff6b6b a0e57c f5f5dc d3d3d3 c0c0c0 b0b0b0 ffa500 ffd700 d4e157 f0e68c e0e0e0 8d8d8d b87333 b0b0b0 8b4513 c0c0c0 4b0082 dcdcdc e5e4e2 ffd700 696969'.split(' ')
    expect(elementCatalog.map(e => e.id)).toEqual(symbols.map((_, i) => i + 1))
    expect(elementCatalog.map(e => e.symbol)).toEqual(symbols)
    expect(elementCatalog.map(e => e.atomicNumber)).toEqual(numbers)
    expect(elementCatalog.map(e => e.color)).toEqual(colors.map(color => '#' + color))
    for (const e of elementCatalog) {
      expect(existsSync('public/' + e.spritePath)).toBe(true)
      expect(byFormula.has(e.simpleSubstanceFormula)).toBe(true)
    }
  })
  it('проверяет формулы, составы и уникальность веществ', () => {
    expect(byFormula.size).toBe(substanceCatalog.length)
    expect(new Set(substanceCatalog.map(s => s.id)).size).toBe(substanceCatalog.length)
    for (const substance of substanceCatalog) expect(parseFormula(substance.formula).composition).toEqual(substance.composition)
  })
  it('проверяет все реакции и ссылки на вещества', () => {
    expect(new Set(reactions.map(r => r.id)).size).toBe(reactions.length)
    for (const r of reactions) {
      for (const formula of [...r.reactants, ...r.products]) expect(byFormula.has(formula)).toBe(true)
      expect(balanceEquation(r.reactants.join('+') + '->' + r.products.join('+')).known, r.id).toBe(true)
    }
  })
})
