import { useState } from 'react'
import { balanceEquation, equationText, findReactions, parseEquation, parseTerm, type Balanced, type Reaction as KnownReaction, type Term } from '../chemistry/equation'
import { byFormula, formatFormula } from '../chemistry/formula'
import type { Mode } from '../storage/labStorage'
import type { Log, Save, SelectSubject } from './Builder'
import { errorText } from './common'
import { Stoichiometry } from './Stoichiometry'

const unknown = 'Реакция не найдена в базе данных DEMO. Проверьте формулы или введите продукты реакции самостоятельно для балансировки.'

function termText(term: Term) { return (term.coefficient === 1 ? '' : term.coefficient) + term.formula }

function TermControls({ terms, update }: { terms: Term[]; update: (terms: Term[]) => void }) {
  return <div className="chips">{terms.map((term, i) => {
    const formula = formatFormula(term.formula)
    function change(value: number) {
      if (value < 1) update(terms.filter((_, j) => i !== j))
      else update(terms.map((part, j) => i === j ? { ...part, coefficient: Math.min(value, 1e9) } : part))
    }
    return <div className="chip" key={i}><b>{formula}</b>
      <button type="button" aria-label={`Уменьшить коэффициент ${formula}`} onClick={() => change(term.coefficient - 1)}>−</button>
      <input type="number" aria-label={`Коэффициент ${formula}`} min="1" max="1000000000" value={term.coefficient} onChange={event => {
        const value = Number(event.target.value)
        if (value > 0 && Number.isInteger(value)) change(value)
      }} />
      <button type="button" aria-label={`Увеличить коэффициент ${formula}`} onClick={() => change(term.coefficient + 1)}>+</button>
      <button type="button" aria-label={`Удалить ${formula}`} onClick={() => change(0)}>×</button>
    </div>
  })}</div>
}

export function Reaction({ mode, input, setInput, replay, log, save, select, calculate, manual }: {
  mode: Exclude<Mode, 'builder'>; input: string; setInput: (value: string) => void; replay: Record<string, string>;
  log: Log; save: Save; select: SelectSubject; calculate: (formula: string) => void;
  manual: (equation: string) => void
}) {
  const productMode = mode === 'products'
  const [solved, setSolved] = useState<{ query: string; source: string; result: Balanced; reaction?: KnownReaction } | undefined>(() => {
    if (productMode) {
      try {
        const match = input && replay.reaction
          ? findReactions(input.split('+').map(parseTerm)).find(record => record.id === replay.reaction) : undefined
        if (!match) return undefined
        const source = match.reactants.join(' + ') + ' → ' + match.products.join(' + ')
        return { query: input, source, result: balanceEquation(source), reaction: match }
      } catch { return undefined }
    }
    if (replay.stoich !== 'true') return undefined
    try { return { query: input, source: input, result: balanceEquation(input) } } catch { return undefined }
  })
  const [error, setError] = useState('')
  const [options, setOptions] = useState<{ query: string; items: KnownReaction[] }>()
  const [showStoich, setShowStoich] = useState(replay.stoich === 'true')
  const result = solved?.query === input ? solved.result : undefined
  let left: Term[] = []
  let right: Term[] = []
  try {
    if (productMode) left = input.split('+').map(parseTerm)
    else ({ left, right } = parseEquation(input))
  } catch { /* Wait for valid input before creating controls. */ }

  function solve(source: string, reaction?: KnownReaction) {
    const balanced = balanceEquation(source)
    setSolved({ query: input, source, result: balanced, reaction })
    setShowStoich(false)
    setError('')
    log(reaction ? 'Продукты реакции' : 'Балансировка', formatFormula(balanced.text) +
      (reaction ? '\nТип: ' + reaction.reactionType : ''),
      { tab: 'reaction', mode, fields: reaction ? { reactants: input, reaction: reaction.id } : { equation: input } })
  }

  function solveKnown(reaction: KnownReaction) {
    const source = reaction.reactants.join(' + ') + ' → ' + reaction.products.join(' + ')
    try { solve(source, reaction) } catch (error) { setError(errorText(error)) }
  }

  function changeInput(value: string) {
    setInput(value); setSolved(undefined); setError(''); setOptions(undefined); setShowStoich(false)
  }

  return <>
    <h2>{productMode ? 'Поиск продуктов' : 'Балансировка уравнения'}</h2>
    <p className="hint">{productMode ? 'Введите реагенты через «+» или добавьте их из таблицы и инвентаря.' : 'Укажите реагенты и продукты. Разделители: →, -> или =.'}</p>
    <form className="field-row" onSubmit={event => {
      event.preventDefault()
      setOptions(undefined); setSolved(undefined); setShowStoich(false); setError('')
      try {
        if (!productMode) { solve(input); return }
        const found = findReactions(input.split('+').map(parseTerm))
        if (found.length === 0) setError(unknown)
        else if (found.length === 1) solveKnown(found[0])
        else setOptions({ query: input, items: found })
      } catch (error) { setError(errorText(error)) }
    }}>
      <input aria-label={productMode ? 'Реагенты' : 'Уравнение'} maxLength={1400} placeholder={productMode ? 'H₂ + O₂' : 'Fe + O₂ → Fe₂O₃'}
        value={input} onChange={event => changeInput(event.target.value)} />
      <button className="primary">{productMode ? 'Найти' : 'Балансировать'}</button>
    </form>
    {!!left.length && <TermControls terms={left} update={terms => changeInput(productMode ? terms.map(termText).join(' + ') : equationText(terms, right))} />}
    {!productMode && !!right.length && <TermControls terms={right} update={terms => changeInput(equationText(left, terms))} />}
    {input && <button className="quiet" type="button" onClick={() => changeInput('')}>Очистить</button>}
    {error && <p className="error" role="alert">{error}</p>}
    {error === unknown && <button type="button" onClick={() => manual(input + ' → ')}>Ввести продукты</button>}
    {options?.query === input && <div className="result">
      <h3>Выберите вариант реакции</h3>
      <div className="actions">{options.items.map(reaction => <button key={reaction.id} type="button" onClick={() => solveKnown(reaction)}>
        {formatFormula(reaction.products.join(' + '))}
      </button>)}</div>
    </div>}
    {result && <section className="result" aria-label="Результат реакции">
      <div className="eyebrow">УРАВНЕНИЕ</div>
      <p className="muted">{formatFormula(solved?.source ?? '')}</p>
      <strong className="formula">{formatFormula(result.text)}</strong>
      <p className="success">Уравнение математически сбалансировано.</p>
      <p>{result.known ? 'Реакция присутствует в базе известных реакций.' : 'Такого уравнения нет в базе известных реакций DEMO.'}</p>
      {solved?.reaction && <p>Тип: {solved.reaction.reactionType}. {solved.reaction.descriptionRu}</p>}
      <details>
        <summary>Проверка сохранения атомов</summary>
        <table><thead><tr><th>Элемент</th><th>Слева</th><th>Справа</th></tr></thead>
          <tbody>{result.count.map(row => <tr key={row.symbol}><th>{row.symbol}</th><td>{row.left}</td><td>{row.right}</td></tr>)}</tbody>
        </table>
        <p>Число атомов каждого элемента совпадает. Химическую возможность устанавливают отдельно.</p>
      </details>
      <details open={productMode}><summary>Участники реакции</summary>
        <p>{result.left.map(term => byFormula.get(term.formula)?.nameRu ?? formatFormula(term.formula)).join(' + ')}</p>
        {result.right.map((term, i) => {
          const substance = byFormula.get(term.formula)
          return <div className="product" key={i}>
            <button type="button" onClick={() => select({ ...term, substance })}>{formatFormula(term.formula)} {substance && '· ' + substance.nameRu}</button>
            <div className="actions">
              <button type="button" onClick={() => calculate(term.formula)}>В калькулятор</button>
              {substance && result.known && <button type="button" onClick={() => save(substance)}>Сохранить {formatFormula(term.formula)}</button>}
            </div>
          </div>
        })}
      </details>
      <button type="button" className="primary" onClick={() => setShowStoich(value => !value)}>{showStoich ? 'Свернуть стехиометрию' : 'К стехиометрии'}</button>
    </section>}
    {result && showStoich && <Stoichiometry equation={result} log={log} fields={replay} />}
  </>
}
