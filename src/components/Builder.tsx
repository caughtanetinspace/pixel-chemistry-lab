import { useState } from 'react'
import { assemble, formatFormula, matchingSubstances, MAX_ATOMS, parseFormula, suggestions, type Substance } from '../chemistry/formula'
import { massDetails } from '../chemistry/calculations'
import { displayNumber, errorText } from './common'
import type { Replay } from '../storage/labStorage'
import type { Subject } from './Visualizer'

export type Log = (label: string, result: string, replay: Replay) => void
export type Save = (substance: Substance) => void
export type SelectSubject = (subject: Subject) => void

export function Builder({ formula, setFormula, log, save, select, calculate }: {
  formula: string; setFormula: (value: string) => void; log: Log; save: Save;
  select: SelectSubject; calculate: (formula: string) => void
}) {
  const [picked, setPicked] = useState('')
  const [error, setError] = useState('')
  let parsed
  try { parsed = parseFormula(formula) } catch { /* Report on submission. */ }
  const matches = parsed ? matchingSubstances(parsed.composition) : []
  const known = matches.length > 1 ? matches.find(s => s.formula === picked && s.formula === formula) : matches[0]
  const choices = parsed ? suggestions(parsed.composition).filter(s => s.formula !== known?.formula) : []

  function recognize(value: string, substance?: Substance) {
    try {
      const current = parseFormula(value)
      select({ ...current, substance })
      setError('')
      if (substance) log('Распознавание вещества', `${formatFormula(substance.formula)} · ${substance.nameRu}`,
        { tab: 'reaction', mode: 'builder', fields: { formula: substance.formula } })
    } catch (error) {
      setError(errorText(error))
    }
  }

  return <>
    <h2>Конструктор вещества</h2>
    <p className="hint">Добавьте атомы из таблицы или введите формулу.</p>
    <form className="field-row" onSubmit={event => { event.preventDefault(); recognize(formula, known) }}>
      <input aria-label="Формула вещества" placeholder="Например, H₂O" maxLength={128} value={formula}
        onChange={event => { setFormula(event.target.value); setPicked(event.target.value); setError('') }} />
      <button className="primary">Распознать</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {parsed && <>
      <div className="chips" aria-label="Состав формулы">
        {Object.entries(parsed.composition).map(([symbol, count]) => {
          function update(value: number) {
            const composition = { ...parsed!.composition }
            if (value <= 0) delete composition[symbol]
            else composition[symbol] = Math.min(value, MAX_ATOMS)
            setFormula(assemble(composition))
            setPicked('')
            setError('')
          }
          return <div key={symbol} className="chip"><b>{symbol}</b>
            <button type="button" aria-label={`Уменьшить ${symbol}`} onClick={() => update(count - 1)}>−</button>
            <input aria-label={`Количество атомов ${symbol}`} type="number" min="1" max={MAX_ATOMS} value={count} onChange={event => {
              const value = Number(event.target.value)
              if (Number.isInteger(value) && value > 0) update(value)
            }} />
            <button type="button" aria-label={`Увеличить ${symbol}`} onClick={() => update(count + 1)}>+</button>
            <button type="button" aria-label={`Удалить ${symbol}`} onClick={() => update(0)}>×</button>
          </div>
        })}
      </div>
      <section className="result" aria-label="Результат конструктора">
        <strong className="formula">{formatFormula(known?.formula ?? parsed.formula)}</strong>
        <p>{known?.nameRu ?? (matches.length ? 'Выберите вещество с этим составом.' : 'Вещество не найдено в базе данных DEMO.')}</p>
        <p>{displayNumber(massDetails(parsed.composition).molarMass)} г/моль</p>
        <div className="actions">
          <button type="button" onClick={() => calculate(known?.formula ?? parsed.formula)}>В калькулятор</button>
          {known && <button className="primary" type="button" onClick={() => { recognize(known.formula, known); save(known) }}>Сохранить вещество</button>}
        </div>
      </section>
      {!!choices.length && <div className="suggestions">
        <h3>Вещества из этих элементов</h3>
        <div className="actions">{choices.map(s => <button key={s.formula} type="button" onClick={() => {
          setFormula(s.formula); setPicked(s.formula); recognize(s.formula, s)
        }}>{formatFormula(s.formula)} · {s.nameRu}</button>)}</div>
      </div>}
    </>}
    {formula && <button className="quiet" type="button" onClick={() => { setFormula(''); setPicked(''); setError('') }}>Очистить состав</button>}
  </>
}
