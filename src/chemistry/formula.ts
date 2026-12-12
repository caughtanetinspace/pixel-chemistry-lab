import elementData from '../data/elements.json'
import substanceData from '../data/substances.json'

export type Composition = Record<string, number>
export type Element = typeof elementData[number]
export type Substance = Omit<typeof substanceData[number], 'composition'> & { composition: Composition }
export const elements = elementData
export const bySymbol = new Map(elements.map(element => [element.symbol, element]))
export const MAX_ATOMS = 9999
const subscripts = '₀₁₂₃₄₅₆₇₈₉'

export function parseFormula(input: string) {
  const formula = input.trim().replace(/[₀-₉]/g, digit => String(subscripts.indexOf(digit)))
  if (!formula) throw new Error('Введите химическую формулу.')
  if (formula.length > 128) throw new Error('Формула слишком длинная (максимум 128 символов).')
  let pos = 0

  function index() {
    const digits = /^\d+/.exec(formula.slice(pos))?.[0]
    if (!digits) return 1
    pos += digits.length
    const value = Number(digits)
    if (digits.startsWith('0') || value > MAX_ATOMS) {
      throw new Error('Индекс должен быть целым числом от 1 до 9999 без ведущих нулей.')
    }
    return value
  }

  function group(depth: number): Composition {
    if (depth > 8) throw new Error('Допустимо не более восьми уровней скобок.')
    const result: Composition = {}
    while (pos < formula.length && formula[pos] !== ')') {
      let part: Composition
      if (formula[pos] === '(') {
        pos++
        part = group(depth + 1)
        if (formula[pos] !== ')') throw new Error('Закройте круглую скобку.')
        pos++
      } else {
        const symbol = /^[A-Z][a-z]?/.exec(formula.slice(pos))?.[0]
        if (!symbol) throw new Error(`Проверьте символ «${formula[pos]}» в позиции ${pos + 1}. Заряды, гидраты и изотопы не поддерживаются.`)
        if (!bySymbol.has(symbol)) throw new Error(`Элемент «${symbol}» отсутствует среди 25 элементов DEMO. Проверьте регистр.`)
        pos += symbol.length
        part = { [symbol]: 1 }
      }
      const multiplier = index()
      for (const [symbol, count] of Object.entries(part)) {
        result[symbol] = (result[symbol] ?? 0) + count * multiplier
        if (result[symbol] > MAX_ATOMS) throw new Error('Число атомов одного элемента не может превышать 9999.')
      }
    }
    if (!Object.keys(result).length) throw new Error('Проверьте состав формулы и круглые скобки.')
    return result
  }

  const composition = group(0)
  if (pos !== formula.length) throw new Error('Лишняя закрывающая скобка.')
  return { formula, composition }
}

export function formatFormula(formula: string) {
  return formula.replace(/([a-zA-Z)])(\d+)/g, (_, prefix: string, digits: string) =>
    prefix + [...digits].map(digit => subscripts[Number(digit)]).join(''))
}

export function assemble(composition: Composition) {
  return Object.entries(composition).map(([symbol, count]) => symbol + (count === 1 ? '' : count)).join('')
}

export function compositionKey(composition: Composition) {
  return assemble(Object.fromEntries(Object.entries(composition).sort(([a], [b]) => a.localeCompare(b))))
}

export function matchingSubstances(composition: Composition) {
  const key = compositionKey(composition)
  return substances.filter(substance => compositionKey(substance.composition) === key)
}

export function suggestions(composition: Composition) {
  const symbols = Object.keys(composition)
  return substances.filter(({ composition: candidate }) =>
    symbols.length === Object.keys(candidate).length && symbols.every(symbol => symbol in candidate))
}

export function identify(parsed: ReturnType<typeof parseFormula>) {
  const matches = matchingSubstances(parsed.composition)
  return byFormula.get(parsed.formula) ?? (matches.length === 1 ? matches[0] : undefined)
}

export const substances: Substance[] = substanceData.map(item => ({
  ...item, composition: Object.fromEntries(Object.entries(item.composition)),
}))
export const byFormula = new Map(substances.map(substance => [substance.formula, substance]))
