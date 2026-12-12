import { useState } from 'react'
import { identify, parseFormula, formatFormula } from '../chemistry/formula'
import { convertAmount, massDetails, quantities, type Amount } from '../chemistry/calculations'
import { AmountInputs, copy, defaultAmount, displayNumber as f, errorText, type Notify } from './common'
import type { Log, SelectSubject } from './Builder'

export function Calculator({ formula, setFormula, fields, log, select, notify }: {
  formula: string; setFormula: (formula: string) => void; fields: Record<string, string>;
  log: Log; select: SelectSubject; notify: Notify
}) {
  const [amount, setAmount] = useState<Amount>(() => {
    const kind = Object.hasOwn(quantities, fields.kind ?? '') ? fields.kind as Amount['kind'] : 'mass'
    return fields.value === undefined ? defaultAmount : { kind, value: fields.value, unit: fields.unit }
  })
  const [result, setResult] = useState<ReturnType<typeof solve>>()
  const [error, setError] = useState('')
  function solve() {
    const parsed = parseFormula(formula)
    const substance = identify(parsed)
    const details = massDetails(parsed.composition)
    const converted = amount.value.trim() ? convertAmount(amount, details.molarMass) : undefined
    const name = formatFormula(parsed.formula)
    const particles = substance?.particleType ?? 'частицы по заданной формуле (тип не установлен)'
    const summary = `${name}\nM = ${f(details.molarMass)} г/моль` + (converted ?
      `\nm = ${f(converted.grams)} г\nn = ${f(converted.moles)} моль\nN = ${f(converted.particles)} (${particles})` : '')
    return { parsed, substance, details, converted, summary, name, particles, amount }
  }

  return <>
    <h2>Химический калькулятор</h2>
    <p className="hint">Оставьте количество пустым, чтобы рассчитать только молярную массу и массовые доли.</p>
    <form onSubmit={event => {
      event.preventDefault()
      try {
        const solution = solve()
        setResult(solution); setError('')
        select({ ...solution.parsed, substance: solution.substance })
        log(solution.converted ? 'Расчёт количества вещества' : 'Молярная масса', solution.summary,
          { tab: 'calculator', fields: { formula, ...amount } })
      } catch (error) { setResult(undefined); setError(errorText(error)) }
    }}>
      <label className="field">Формула <input value={formula} maxLength={128} placeholder="H₂O" onChange={event => {
        setFormula(event.target.value); setResult(undefined); setError('')
      }} /></label>
      <AmountInputs particles amount={amount} onChange={value => { setAmount(value); setResult(undefined); setError('') }} />
      <div className="actions">
        <button className="primary">Рассчитать</button>
        <button type="button" onClick={() => { setFormula(''); setAmount(defaultAmount); setResult(undefined); setError('') }}>Очистить</button>
      </div>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {result && result.parsed.formula === formula.trim().replace(/[₀-₉]/g, digit => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(digit))) && <section className="result" aria-label="Результат калькулятора">
      <strong className="formula">{result.name} · {f(result.details.molarMass)} г/моль</strong>
      {result.converted && <dl className="readout"><dt>Масса</dt><dd>{f(result.converted.grams)} г</dd>
        <dt>Количество</dt><dd>{f(result.converted.moles)} моль</dd><dt>Число частиц</dt>
        <dd>{f(result.converted.particles)} <small>({result.particles})</small></dd></dl>}
      <details open><summary>Ход решения</summary>
        <p>M = Σ(Aᵢ × kᵢ) = {result.details.rows.map(row => `${row.count} × ${f(row.atomicMass)}`).join(' + ')} = {f(result.details.molarMass)} г/моль</p>
        {result.converted && <>
          <p>{result.amount.kind === 'mass' ? `n = m / M = ${f(result.converted.input)} / ${f(result.details.molarMass)}`
            : result.amount.kind === 'particles' ? `n = N / Nₐ = ${f(result.converted.input)} / 6,02214076 × 10²³ (деление на Nₐ)`
              : `n = ${f(result.converted.input)} моль после перевода единиц`}</p>
          <p>m = n × M = {f(result.converted.grams)} г<br />N = n × Nₐ = {f(result.converted.particles)}</p>
        </>}
        <div>Массовые доли, wᵢ = Aᵢ × kᵢ / M × 100%<ul>{result.details.rows.map(row =>
          <li key={row.symbol}>{row.symbol} · {f(row.mass)} / {f(result.details.molarMass)} × 100% = {f(row.percent)}%</li>)}</ul></div>
      </details>
      <button type="button" onClick={() => void copy(result.summary, notify)}>Скопировать результат</button>
    </section>}
  </>
}
