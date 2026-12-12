import { useState } from 'react'
import { stoichiometry, type Amount } from '../chemistry/calculations'
import { type Balanced } from '../chemistry/equation'
import { formatFormula } from '../chemistry/formula'
import { AmountInputs, defaultAmount, displayNumber as f, errorText } from './common'
import type { Log } from './Builder'

export function Stoichiometry({ equation, log, fields }: { equation: Balanced; log: Log; fields: Record<string, string> }) {
  const terms = [...equation.left, ...equation.right]
  const [limiting, setLimiting] = useState(fields.limiting === 'true')
  const [selected, setSelected] = useState(() => {
    const i = Number(fields.selected)
    return Number.isInteger(i) && terms[i] ? i : 0
  })
  const [amounts, setAmounts] = useState<Record<number, Amount>>(() => {
    const result: Record<number, Amount> = {}
    terms.forEach((_, i) => {
      if (fields['value' + i] !== undefined) result[i] = { value: fields['value' + i],
        kind: fields['kind' + i] === 'moles' ? 'moles' : 'mass', unit: fields['unit' + i] }
    })
    return result
  })
  const [result, setResult] = useState<ReturnType<typeof stoichiometry>>()
  const [error, setError] = useState('')
  return <section className="result">
    <h3>Стехиометрия</h3>
    <p>Теоретическое протекание, выход 100%.</p>
    <form onSubmit={event => {
      event.preventDefault()
      try {
        const amountsUsed = limiting ? amounts : { [selected]: amounts[selected] }
        const solved = stoichiometry(equation, amountsUsed, limiting)
        setResult(solved); setError('')
        const data = { equation: equation.text, stoich: 'true', limiting: String(limiting), selected: String(selected) } as Record<string, string>
        for (const [i, amount] of Object.entries(amountsUsed)) {
          data['value' + i] = amount.value; data['kind' + i] = amount.kind; data['unit' + i] = amount.unit
        }
        log('Стехиометрия', formatFormula(equation.text) + '\n' + solved.rows.map(row =>
          `${formatFormula(row.formula)} · ${f(row.moles)} моль · ${f(row.grams)} г`).join('\n') +
          (limiting ? '\nЛимитируют ' + solved.limiters.map(i => formatFormula(terms[i].formula)).join(', ') : ''),
          { tab: 'reaction', mode: 'balance', fields: data })
      } catch (error) { setResult(undefined); setError(errorText(error)) }
    }}>
      <label className="check"><input type="checkbox" checked={limiting} onChange={event => {
        setLimiting(event.target.checked); setResult(undefined); setError('')
      }} /> Найти лимитирующий реагент</label>
      {!limiting && <label className="field">Известное количество
        <select value={selected} onChange={event => { setSelected(Number(event.target.value)); setResult(undefined) }}>
          {terms.map((term, i) => <option key={i} value={i}>{formatFormula(term.formula)} · {i < equation.left.length ? 'реагент' : 'продукт'}</option>)}
        </select>
      </label>}
      {(limiting ? equation.left.map((_, i) => i) : [selected]).map(i => <div key={i}>
        <strong>{formatFormula(terms[i].formula)}</strong>
        <AmountInputs label={`Количество ${formatFormula(terms[i].formula)}`} amount={amounts[i] ?? defaultAmount}
          onChange={value => { setAmounts({ ...amounts, [i]: value }); setResult(undefined); setError('') }} />
      </div>)}
      <button className="primary">Рассчитать стехиометрию</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
    {result && <>
      <h3>Ход решения</h3>
      <p>{limiting ? 'ξ = min(nᵢ / νᵢ)' : 'ξ = n₁ / ν₁'} = {f(result.extent)} моль. Для каждого участника n = ν × ξ, m = n × M.</p>
      {limiting ? <>
        <p>nᵢ / νᵢ: {result.extents.map(f).join(' · ')} моль.</p>
        <p>{result.limiters.length > 1 ? 'Совместно лимитируют' : 'Лимитирующий реагент'}: {result.limiters.map(i => formatFormula(terms[i].formula)).join(', ')}.</p>
        <p>Баланс массы: {f(result.startingMass!)} г → {f(result.finalMass!)} г. {result.massBalanced ? 'Масса сохраняется.' : 'Расхождение превышает допустимую погрешность.'}</p>
      </> : <p>{selected < equation.left.length ? 'Остальные реагенты доступны в необходимом количестве.' : 'Показано теоретически необходимое количество исходных веществ.'}</p>}
      <table><thead><tr><th>Формула</th><th>ν</th><th>M, г/моль</th><th>n, моль</th><th>m, г</th></tr></thead>
        <tbody>{result.rows.map((row, i) => <tr key={i}><th>{formatFormula(row.formula)}</th><td>{row.coefficient}</td>
          <td>{f(row.molarMass)}</td><td>{f(row.moles)}</td><td>{f(row.grams)}</td></tr>)}</tbody>
      </table>
      {limiting && <p>Остатки: {result.rows.slice(0, equation.left.length).map(row =>
        `${formatFormula(row.formula)} ${f(row.remainder!)} моль (${f(row.remainderGrams!)} г)`).join(' · ')}.</p>}
    </>}
  </section>
}
