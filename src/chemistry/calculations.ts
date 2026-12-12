import type { Balanced } from './equation'
import { bySymbol, type Composition } from './formula'

export const AVOGADRO = 6.02214076e23
export const quantities = {
  mass: { label: 'Масса', units: { 'мг': 0.001, 'г': 1, 'кг': 1000 } },
  moles: { label: 'Количество вещества', units: { 'ммоль': 0.001, 'моль': 1, 'кмоль': 1000 } },
  particles: { label: 'Число частиц', units: { 'частиц': 1 } },
}
export type Quantity = keyof typeof quantities
export type Amount = { value: string; kind: Quantity; unit: string }

export function numeric(value: string) {
  const normalized = value.trim().replace(',', '.')
  if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) {
    throw new Error('Введите неотрицательное число (можно использовать точку или запятую).')
  }
  const result = Number(normalized)
  // Keep the full input range safe for subsequent products and quotients.
  if (!Number.isFinite(result) || result > 1e100
      || (result < 1e-100 && /[1-9]/.test(normalized.split(/e/i)[0]))) {
    throw new Error('Число выходит за пределы точности калькулятора.')
  }
  return result
}

export function massDetails(composition: Composition) {
  const rows = Object.entries(composition).map(([symbol, count]) => {
    const atomicMass = bySymbol.get(symbol)!.atomicMass
    return { symbol, count, atomicMass, mass: count * atomicMass }
  })
  const molarMass = rows.reduce((acc, row) => acc + row.mass, 0)
  return { molarMass, rows: rows.map(row => ({ ...row, percent: 100 * row.mass / molarMass })) }
}

export function convertAmount(amount: Amount, molarMass: number) {
  const units: Record<string, number> = quantities[amount.kind].units
  if (!Object.hasOwn(units, amount.unit)) throw new Error('Выберите единицу измерения.')
  const input = numeric(amount.value) * units[amount.unit]
  const moles = amount.kind === 'mass' ? input / molarMass : amount.kind === 'particles' ? input / AVOGADRO : input
  return { input, moles, grams: moles * molarMass, particles: moles * AVOGADRO }
}

export function stoichiometry(equation: Balanced, inputs: Record<number, Amount>, limiting: boolean) {
  const terms = [...equation.left, ...equation.right]
  const masses = terms.map(term => massDetails(term.composition).molarMass)
  const indices = limiting ? equation.left.map((_, i) => i) : Object.keys(inputs).map(Number)
  if (!indices.length || indices.some(i => !inputs[i] || !terms[i])) throw new Error('Заполните исходные количества.')
  const initial = indices.map(i => convertAmount(inputs[i], masses[i]).moles)
  const extents = indices.map((i, j) => initial[j] / terms[i].coefficient)
  const extent = Math.min(...extents)
  const limiters = limiting ? indices.filter((_, j) =>
    Math.abs(extents[j] - extent) <= 1e-10 * Math.max(extents[j], extent)) : []
  const rows = terms.map((term, i) => {
    const moles = term.coefficient * extent
    const remainder = limiting && i < equation.left.length ? Math.max(0, initial[i] - moles) : undefined
    return { ...term, molarMass: masses[i], moles, grams: moles * masses[i], remainder,
      remainderGrams: remainder === undefined ? undefined : remainder * masses[i] }
  })
  const startingMass = limiting ? initial.reduce((acc, moles, i) => acc + moles * masses[i], 0) : undefined
  const finalMass = limiting ? rows.reduce((acc, row, i) => acc + (i < equation.left.length ? row.remainderGrams! : row.grams), 0) : undefined
  return { rows, extent, extents, limiters, startingMass, finalMass,
    massBalanced: startingMass !== undefined && finalMass !== undefined &&
      Math.abs(startingMass - finalMass) <= 1e-10 * Math.max(startingMass, finalMass) }
}
