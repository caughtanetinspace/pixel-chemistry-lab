import { useEffect, useRef, useState, type DragEvent } from 'react'
import background from '../assets/3.jpg'
import { assemble, byFormula, bySymbol, elements, formatFormula, MAX_ATOMS, parseFormula, type Element, type Substance } from './chemistry/formula'
import { parseTerm, equationText, parseEquation } from './chemistry/equation'
import { Builder, type Log } from './components/Builder'
import { Reaction } from './components/Reaction'
import { Calculator } from './components/Calculator'
import { History } from './components/History'
import { SubjectInfo, Sprite, Visualizer, type Subject } from './components/Visualizer'
import { Confirm } from './components/common'
import { readStorage, writeStorage, type Mode, type Replay, type Tab } from './storage/labStorage'

const tabLabels: Record<Tab, string> = { reaction: 'Реакции', calculator: 'Калькулятор', history: 'История' }
const modeLabels: Record<Mode, string> = { builder: 'Вещества', products: 'Продукты', balance: 'Балансировка' }
const slotXs = [767, 818, 869]
const slotYs = [221, 272, 323, 375, 426, 477]
const itemType = 'application/x-pixel-lab'
type Item = { type: 'element' | 'substance'; formula: string }
const toSubject = (substance: Substance): Subject => ({ ...substance, substance })

function appendTerm(query: string, formula: string) {
  if (!query.trim()) return formula
  try {
    const terms = query.split('+').map(parseTerm)
    const existing = terms.find(term => term.formula === formula)
    if (existing) existing.coefficient = Math.min(1e9, existing.coefficient + 1)
    else terms.push(parseTerm(formula))
    return terms.map(term => (term.coefficient > 1 ? term.coefficient : '') + term.formula).join(' + ')
  } catch {
    return query.trimEnd().endsWith('+') ? query + ' ' + formula : query + ' + ' + formula
  }
}

export default function App() {
  const [stored, setStored] = useState(readStorage)
  const { tab, slots, history } = stored
  const [mode, setMode] = useState<Mode>('builder')
  const [selected, setSelected] = useState<Subject | null>(null)
  const [hovered, setHovered] = useState<Subject | null>(null)
  const [table, setTable] = useState(false)
  const [drag, setDrag] = useState<Item | null>(null)
  const [over, setOver] = useState(false)
  const [notice, setNotice] = useState({ text: '', id: 0 })
  const [highlighted, setHighlighted] = useState<number | null>(null)
  const [preparingSlot, setPreparingSlot] = useState<number | null>(null)
  const [builder, setBuilder] = useState('')
  const [reactants, setReactants] = useState('')
  const [equation, setEquation] = useState('')
  const [calcFormula, setCalcFormula] = useState('')
  const [replay, setReplay] = useState<{ fields: Record<string, string>; id: number }>({ fields: {}, id: 0 })
  const [storageFailed, setStorageFailed] = useState(false)
  const [scale, setScale] = useState(1)
  const shell = useRef<HTMLDivElement>(null)
  const tableButton = useRef<HTMLButtonElement>(null)
  const workspace = useRef<HTMLDivElement>(null)
  const subject = hovered ?? selected
  const notify = (text: string) => setNotice(previous => ({ text, id: previous.id + 1 }))
  const select = (value: Subject) => { setSelected(value); setHovered(null) }
  const setTab = (next: Tab) => setStored(old => ({ ...old, tab: next }))

  useEffect(() => { setStorageFailed(!writeStorage(stored)) }, [stored])
  useEffect(() => {
    const node = shell.current!
    const observer = new ResizeObserver(entries => setScale(entries[0].contentRect.width / 985))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!notice.text) return
    const timeout = window.setTimeout(() => { setNotice(old => ({ ...old, text: '' })); setHighlighted(null) }, 4400)
    return () => window.clearTimeout(timeout)
  }, [notice])
  useEffect(() => {
    if (!table) return
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTable(false); setHovered(null); tableButton.current?.focus()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [table])
  useEffect(() => { workspace.current?.scrollTo(0, 0) }, [tab, mode, replay.id])

  const log: Log = (label, result, input) => setStored(old => ({
    ...old, history: [{ id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, date: Date.now(), label, result, replay: input }, ...old.history].slice(0, 100),
  }))

  function save(substance: Substance) {
    const existing = slots.indexOf(substance.formula)
    if (existing >= 0) {
      setHighlighted(existing); notify('Это вещество уже сохранено.'); return
    }
    const free = slots.indexOf(null)
    if (free < 0) {
      notify('Инвентарь заполнен. Освободите ячейку для сохранения нового вещества.'); return
    }
    setStored(old => ({ ...old, slots: old.slots.map((value, i) => i === free ? substance.formula : value) }))
    setHighlighted(free); notify(`${formatFormula(substance.formula)} · вещество сохранено.`)
  }

  function calculate(formula: string) {
    setCalcFormula(formula); setReplay(old => ({ fields: {}, id: old.id + 1 })); setTab('calculator')
  }

  function reopen(request: Replay) {
    setTab(request.tab); setTable(false); setHovered(null)
    const fields = request.fields
    setReplay(old => ({ id: old.id + 1, fields }))
    if (request.tab === 'calculator') setCalcFormula(fields.formula ?? '')
    else {
      setMode(request.mode ?? 'builder')
      if (request.mode === 'products') setReactants(fields.reactants ?? '')
      else if (request.mode === 'balance') setEquation(fields.equation ?? '')
      else setBuilder(fields.formula ?? '')
    }
    notify('Исходные данные восстановлены.')
  }

  function activate(item: Item) {
    const element = item.type === 'element' ? bySymbol.get(item.formula) : undefined
    const substance = item.type === 'substance' ? byFormula.get(item.formula) : undefined
    if (element) select({ element })
    else if (substance) select(toSubject(substance))
    else return

    if (tab === 'calculator') {
      calculate(element?.symbol ?? item.formula)
      return
    }
    if (tab !== 'reaction') return
    if (mode === 'builder') {
      if (element) {
        try {
          const composition = builder.trim() ? parseFormula(builder).composition : {}
          const count = (composition[element.symbol] ?? 0) + 1
          if (count > MAX_ATOMS) { notify('Достигнут предел числа атомов.'); return }
          composition[element.symbol] = count
          setBuilder(assemble(composition))
        } catch { notify('Исправьте или очистите введённую формулу, чтобы добавить атом.') }
      } else setBuilder(item.formula)
    } else {
      const formula = element?.simpleSubstanceFormula ?? item.formula
      if (element) notify(`${element.nameRu}: реагент ${formatFormula(formula)}.`)
      if (mode === 'products') setReactants(value => appendTerm(value, formula))
      else {
        try {
          const { left, right } = parseEquation(equation)
          setEquation(appendTerm(left.map(term => (term.coefficient > 1 ? term.coefficient : '') + term.formula).join(' + '), formula)
            + ' → ' + equationText([], right).slice(3))
        } catch {
          const [original, ...rest] = equation.split(/->|→|=/)
          setEquation(appendTerm(original, formula) + ' → ' + rest.join(' → ').trim())
        }
      }
    }
  }

  function dragStart(event: DragEvent, item: Item) {
    event.dataTransfer.setData(itemType, JSON.stringify(item))
    event.dataTransfer.effectAllowed = 'copy'
    setDrag(item)
  }

  function dragEnd() { setDrag(null); setOver(false) }
  const composition = subject && ('element' in subject ? { [subject.element.symbol]: 1 } : subject.composition)
  const symbol = subject && ('element' in subject ? subject.element.symbol : formatFormula(subject.formula))
  const entries = Object.entries(composition ?? {})
  const firstSlot = preparingSlot === null ? null : slots[preparingSlot]
  const inventorySubject = firstSlot ? byFormula.get(firstSlot) : undefined

  return <main className="lab-shell" ref={shell} aria-label="Лаборатория">
    <div className="lab" style={{ transform: `scale(${scale})` }}>
      <img className="lab-background" src={background} alt="" draggable={false} />
      <div className="visualization"><Visualizer subject={subject} /></div>
      <section className="composition" aria-label="Элементный состав">
        <span className="subject-symbol" title={symbol || ''}>{symbol || '—'}</span>
        {entries.slice(0, entries.length > 4 ? 3 : 4).map(([name, count], i) => <span className="composition-cell" data-slot={i} key={name}>
          <Sprite element={bySymbol.get(name)!} /><small aria-label={`Количество ${name}`}>{count}</small>
        </span>)}
        {entries.length > 4 && <button className="composition-cell" data-slot="3" onClick={() => document.getElementById('element-info')?.focus()}
          title={entries.slice(3).map(([name, count]) => `${name} × ${count}`).join(', ')}>+{entries.length - 3}</button>}
      </section>
      <section className="element-info" id="element-info" aria-label="Сведения об объекте" tabIndex={0}><SubjectInfo subject={subject} /></section>
      <header className="heading">
        <div className="eyebrow"><i /> УЧЕБНАЯ ЛАБОРАТОРИЯ</div>
        <h1>Pixel Chemistry Lab</h1>
        <nav aria-label="Вкладки лаборатории">{(Object.keys(tabLabels) as Tab[]).map(name =>
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => { setTab(name); setPreparingSlot(null) }}>{tabLabels[name]}</button>
        )}</nav>
      </header>
      <button className="table-switch" type="button" ref={tableButton} aria-controls="element-table" aria-expanded={table}
        onClick={() => { setTable(value => !value); setHovered(null); setPreparingSlot(null) }}>
        <span className="table-icon" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>
        <strong>Таблица<br />элементов</strong>
        <span className="table-link">25 элементов <span aria-hidden="true">{table ? '−' : '↗'}</span></span>
      </button>
      <section className={`workspace ${drag && tab !== 'history' ? 'droppable' : ''} ${over ? 'drop-over' : ''}`}
        aria-label="Рабочая область"
        onDragOver={event => {
          if (tab === 'history' || !event.dataTransfer.types.includes(itemType)) return
          event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setOver(true)
        }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false) }}
        onDrop={event => {
          event.preventDefault()
          if (drag && tab !== 'history' && event.dataTransfer.types.includes(itemType)) activate(drag)
          dragEnd()
        }}>
        {tab === 'reaction' && <nav className="modes" aria-label="Режимы реакций">{(Object.keys(modeLabels) as Mode[]).map(name =>
          <button type="button" key={name} aria-pressed={mode === name} onClick={() => {
            setMode(name); setReplay(old => ({ fields: {}, id: old.id + 1 }))
          }}>{modeLabels[name]}</button>
        )}</nav>}
        <div ref={workspace} className="workspace-scroll">
          {tab === 'reaction' && mode === 'builder' && <Builder key={replay.id} formula={builder} setFormula={setBuilder} log={log} save={save} select={select} calculate={calculate} />}
          {tab === 'reaction' && mode !== 'builder' && <Reaction key={mode + replay.id} mode={mode}
            input={mode === 'products' ? reactants : equation} setInput={mode === 'products' ? setReactants : setEquation}
            replay={replay.fields} log={log} save={save} select={select} calculate={calculate}
            manual={value => { setEquation(value); setMode('balance') }} />}
          {tab === 'calculator' && <Calculator key={replay.id} formula={calcFormula} setFormula={setCalcFormula} fields={replay.fields}
            log={log} select={select} notify={notify} />}
          {tab === 'history' && <History entries={history} remove={id => setStored(old => ({ ...old, history: old.history.filter(entry => entry.id !== id) }))}
            clear={() => setStored(old => ({ ...old, history: [] }))} reopen={reopen} notify={notify} />}
        </div>
      </section>
      <section aria-label="Инвентарь">
        <div className="inventory-label"><span>ИНВЕНТАРЬ</span><span>{slots.filter(Boolean).length} / 18</span></div>
        {slots.map((formula, i) => {
          const substance = formula ? byFormula.get(formula) : undefined
          const item: Item = { type: 'substance', formula: formula ?? '' }
          const name = substance ? `${formatFormula(substance.formula)} · ${substance.nameRu}` : `Пустая ячейка ${i+1}`
          return <button key={i} type="button" className={`inventory-slot ${highlighted === i ? 'highlight' : ''} ${drag?.formula === formula && drag?.type === 'substance' ? 'dragging' : ''}`}
            style={{ left: slotXs[i % 3], top: slotYs[Math.floor(i/3)] }}
            aria-label={name} title={name} disabled={!substance} draggable={!!substance}
            onMouseEnter={() => substance && setHovered(toSubject(substance))} onMouseLeave={() => setHovered(null)}
            onFocus={() => substance && setHovered(toSubject(substance))} onBlur={() => setHovered(null)}
            onDragStart={event => dragStart(event, item)} onDragEnd={dragEnd}
            onClick={() => { activate(item); setPreparingSlot(i); setTable(false) }}>
            {substance && <><span className="inventory-dots" aria-hidden="true">{Object.keys(substance.composition).slice(0, 4).map(symbol =>
              <i key={symbol} style={{ backgroundColor: bySymbol.get(symbol)?.color }} />
            )}</span><b>{formatFormula(substance.formula)}</b></>}
          </button>
        })}
      </section>
      {table && <section id="element-table" className="element-table" aria-label="Таблица элементов">
        <div className="panel-title"><h2>Таблица элементов</h2><button type="button" aria-label="Закрыть таблицу" onClick={() => {
          setTable(false); setHovered(null); tableButton.current?.focus()
        }}>×</button></div>
        <div className="element-grid">{elements.map((element: Element) => {
          const item: Item = { type: 'element', formula: element.symbol }
          return <button type="button" aria-label={`${element.symbol} · ${element.nameRu}`} key={element.symbol}
            title={`${element.atomicNumber} · ${element.nameRu}`} draggable
            className={drag?.formula === element.symbol && drag?.type === 'element' ? 'dragging' : ''}
            aria-pressed={!!(selected && 'element' in selected && selected.element.symbol === element.symbol)}
            onDragStart={event => dragStart(event, item)} onDragEnd={dragEnd}
            onMouseEnter={() => setHovered({ element })} onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered({ element })} onBlur={() => setHovered(null)} onClick={() => activate(item)}>
            <Sprite element={element} />
          </button>
        })}</div>
        <p>Нажмите или перетащите карточку.</p>
      </section>}
      {inventorySubject && <div className="inventory-actions">
        <div className="panel-title"><h2>{formatFormula(inventorySubject.formula)} · {inventorySubject.nameRu}</h2>
          <button aria-label="Закрыть карточку вещества" type="button" onClick={() => setPreparingSlot(null)}>×</button>
        </div>
        <div className="actions">
          <button type="button" onClick={() => { calculate(inventorySubject.formula); setPreparingSlot(null) }}>В калькулятор</button>
          <Confirm label="Удалить вещество" message="Освободить ячейку?" action={() => {
            setStored(old => ({ ...old, slots: old.slots.map((value, i) => i === preparingSlot ? null : value) }))
            setPreparingSlot(null); notify('Вещество удалено из инвентаря.')
          }} />
        </div>
      </div>}
      <footer className="lab-footer">
        <span>Виртуальные расчёты · DEMO</span><span>25 элементов · {slots.length} ячеек</span>
      </footer>
      <div className="notice" role="status">{notice.text || (storageFailed ? 'Хранилище недоступно. Данные останутся до закрытия страницы.' : '')}</div>
    </div>
    <p className="small-screen">Для удобной работы поверните экран горизонтально или откройте лабораторию на компьютере.</p>
  </main>
}
