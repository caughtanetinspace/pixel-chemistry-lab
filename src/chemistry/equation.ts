import reactions from '../data/reactions.json'
import { identify, parseFormula } from './formula'

export { reactions }
export type Reaction = typeof reactions[number]
export type Term = ReturnType<typeof parseFormula> & { coefficient: number }

export function parseTerm(input: string): Term {
  const match = input.trim().match(/^(\d+)?\s*(.*)$/)
  const coefficient = Number(match?.[1] ?? 1)
  if (coefficient < 1 || coefficient > 1e9) throw new Error('Коэффициент должен быть целым числом от 1 до 10⁹.')
  return { ...parseFormula(match?.[2] ?? ''), coefficient }
}

export function parseEquation(input: string) {
  if (input.length > 1400) throw new Error('Уравнение слишком длинное.')
  const sides = input.split(/->|→|=/)
  if (sides.length !== 2 || sides.some(side => !side.trim())) {
    throw new Error('Введите реагенты и продукты через →, -> или =.')
  }
  const left = sides[0].split('+').map(parseTerm)
  const right = sides[1].split('+').map(parseTerm)
  if (left.length + right.length > 16) throw new Error('Допустимо до 16 участников уравнения.')
  return { left, right }
}

function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b)
}

class Fraction {
  readonly n: bigint
  readonly d: bigint

  constructor(n: bigint, d = 1n) {
    const factor = d < 0n ? -gcd(n, d) : gcd(n, d)
    this.n = n / factor
    this.d = d / factor
  }

  subtract(b: Fraction) { return new Fraction(this.n * b.d - b.n * this.d, this.d * b.d) }
  multiply(b: Fraction) { return new Fraction(this.n * b.n, this.d * b.d) }
  divide(b: Fraction) { return new Fraction(this.n * b.d, this.d * b.n) }
}

export function equationText(left: Term[], right: Term[]) {
  const side = (terms: Term[]) => terms.map(({ coefficient, formula }) => (coefficient === 1 ? '' : coefficient) + formula).join(' + ')
  return side(left) + ' → ' + side(right)
}

const listKey = (formulas: string[]) => [...new Set(formulas)].sort().join('+')

export function findReactions(terms: Term[]) {
  const key = listKey(terms.map(term => identify(term)?.formula ?? term.formula))
  return reactions.filter(reaction => listKey(reaction.reactants) === key)
}

export function balanceEquation(input: string) {
  const { left, right } = parseEquation(input)
  const terms = [...left, ...right]
  const symbols = [...new Set(terms.flatMap(term => Object.keys(term.composition)))]
  const matrix = symbols.map(symbol => terms.map((term, i) =>
    new Fraction(BigInt((term.composition[symbol] ?? 0) * (i < left.length ? 1 : -1)))))
  const pivots: number[] = []
  for (let col = 0; col < terms.length; col++) {
    const row = pivots.length
    const selected = matrix.findIndex((values, i) => i >= row && values[col].n !== 0n)
    if (selected === -1) continue
    ;[matrix[row], matrix[selected]] = [matrix[selected], matrix[row]]
    const pivot = matrix[row][col]
    matrix[row] = matrix[row].map(value => value.divide(pivot))
    for (let i = 0; i < matrix.length; i++) {
      if (i === row) continue
      const factor = matrix[i][col]
      if (factor.n !== 0n) matrix[i] = matrix[i].map((value, j) => value.subtract(matrix[row][j].multiply(factor)))
    }
    pivots.push(col)
  }

  if (pivots.length === terms.length) throw new Error('Для этого уравнения невозможно сохранить число атомов.')
  if (pivots.length < terms.length - 1) throw new Error('Уравнение неоднозначно. Укажите более точный набор реагентов и продуктов.')
  const free = terms.findIndex((_, i) => !pivots.includes(i))
  const solution = terms.map((_, i) => i === free ? new Fraction(1n) : new Fraction(-matrix[pivots.indexOf(i)][free].n, matrix[pivots.indexOf(i)][free].d))
  if (solution.some(value => value.n <= 0n)) throw new Error('Не существует решения со всеми положительными коэффициентами.')
  const lcm = solution.reduce((acc, value) => (acc / gcd(acc, value.d)) * value.d, 1n)
  const integers = solution.map(value => value.n * (lcm / value.d))
  const divisor = integers.reduce((acc, value) => gcd(acc, value))
  integers.forEach((value, i) => {
    const coefficient = value / divisor
    if (coefficient > 1000000000n) throw new Error('Коэффициенты превышают предел DEMO.')
    terms[i].coefficient = Number(coefficient)
  })
  const totals = (side: Term[], symbol: string) => side.reduce((acc, term) => acc + (term.composition[symbol] ?? 0) * term.coefficient, 0)
  const count = symbols.map(symbol => ({ symbol, left: totals(left, symbol), right: totals(right, symbol) }))
  if (count.some(row => row.left !== row.right)) throw new Error('Не удалось подтвердить сохранение атомов.')
  const productKey = listKey(right.map(term => identify(term)?.formula ?? term.formula))
  return { left, right, count, text: equationText(left, right),
    known: findReactions(left).some(reaction => listKey(reaction.products) === productKey) }
}

export type Balanced = ReturnType<typeof balanceEquation>
