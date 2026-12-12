import type { SyntheticEvent } from 'react'
import { bySymbol, formatFormula, type Composition, type Element, type Substance } from '../chemistry/formula'
import { displayNumber } from './common'
import { massDetails } from '../chemistry/calculations'

export type Subject = { element: Element } | { formula: string; composition: Composition; substance?: Substance }
type Node = [symbol: string, x: number, y: number]
type Bond = [a: number, b: number, order?: number]
type Structure = { nodes: Node[]; bonds: Bond[] }
const structures: Record<string, Structure> = {
  H2: { nodes: [['H', 71, 66], ['H', 111, 66]], bonds: [[0, 1]] },
  O2: { nodes: [['O', 64, 66], ['O', 118, 66]], bonds: [[0, 1, 2]] },
  N2: { nodes: [['N', 64, 66], ['N', 118, 66]], bonds: [[0, 1, 3]] },
  H2O: { nodes: [['O', 91, 62], ['H', 49, 94], ['H', 133, 94]], bonds: [[0, 1], [0, 2]] },
  CO2: { nodes: [['C', 91, 66], ['O', 40, 66], ['O', 142, 66]], bonds: [[0, 1, 2], [0, 2, 2]] },
  NH3: { nodes: [['N', 91, 62], ['H', 48, 65], ['H', 134, 65], ['H', 91, 100]], bonds: [[0, 1], [0, 2], [0, 3]] },
  CH4: { nodes: [['C', 91, 65], ['H', 54, 35], ['H', 128, 35], ['H', 54, 95], ['H', 128, 95]], bonds: [[0, 1], [0, 2], [0, 3], [0, 4]] },
}

export function Sprite({ element }: { element: Element }) {
  const fallback = (event: SyntheticEvent<HTMLImageElement>) => { event.currentTarget.hidden = true }
  return <span className="sprite" style={{ backgroundColor: element.color }}>
    <span aria-hidden="true">{element.symbol}</span>
    <img draggable={false} src={import.meta.env.BASE_URL + element.spritePath} alt="" onError={fallback} />
  </span>
}

function Atom({ node: [symbol, x, y], radius }: { node: Node; radius: number }) {
  const color = bySymbol.get(symbol)?.color
  const dark = ['C', 'I', 'Br', 'Pb', 'Cu', 'Fe'].includes(symbol)
  return <g>
    <circle cx={x + 2} cy={y + 3} r={radius} fill="#111727" opacity=".8" />
    <circle cx={x} cy={y} r={radius} fill={color} stroke="#b3bfce" strokeWidth="1" />
    <path d={`M${x-radius*.65} ${y-4} q0 ${-radius*.65} ${radius*.65} ${-radius*.65}`} fill="none" stroke="#fff" opacity=".36" strokeWidth="3" />
    <text x={x} y={y+4} textAnchor="middle" fill={dark ? '#fff' : '#1a2231'} fontSize={radius < 15 ? 9 : 12} fontWeight="bold">{symbol}</text>
  </g>
}

export function Visualizer({ subject }: { subject: Subject | null }) {
  const atom = subject && 'element' in subject ? subject.element : undefined
  const compound = subject && 'composition' in subject ? subject : undefined
  const structure = !subject ? structures.H2O : compound?.substance ? structures[compound.substance.formula] : undefined
  const entries = Object.entries(compound?.composition ?? {})
  const caption = atom ? 'УСЛОВНАЯ МОДЕЛЬ АТОМА' : !subject ? 'ОБРАЗЕЦ · H₂O' : structure ? 'УПРОЩЁННАЯ МОДЕЛЬ' : 'Схема элементного состава'
  return <div className="viewer">
    <div className="viewer-label"><i /> ВИЗУАЛИЗАЦИЯ</div>
    <svg viewBox="0 0 182 131" role="img" aria-label={caption} className="molecule">
      <path d="M91 13v107M23 66h136" stroke="#4a5775" strokeDasharray="2 5" />
      {atom && <>
        <circle cx="91" cy="66" r="44" stroke="#52617b" strokeDasharray="3 5" fill="none" />
        <Atom node={[atom.symbol, 91, 66]} radius={29} />
        <text x="146" y="115" fill="#b3c5db" fontSize="11">Z {atom.atomicNumber}</text>
      </>}
      {structure?.bonds.flatMap(([a, b, order = 1]) => {
        const [, x, y] = structure.nodes[a]
        const [, x2, y2] = structure.nodes[b]
        const len = Math.hypot(x2-x, y2-y)
        return Array.from({ length: order }, (_, j) => {
          const offset = (j - (order-1)/2) * 5
          const dx = (y2-y)/len * offset
          const dy = (x-x2)/len * offset
          return <line key={`${a}-${b}-${j}`} x1={x+dx} y1={y+dy} x2={x2+dx} y2={y2+dy} stroke="#d7e3ed" strokeWidth="3" />
        })
      })}
      {structure?.nodes.map((node, i) => <Atom key={i} node={node} radius={node[0] === 'H' ? 13 : 20} />)}
      {!structure && entries.slice(0, 12).map(([symbol, count], i) => {
        const x = 25 + i % 4 * 44
        const y = 24 + Math.floor(i / 4) * 36
        return <g key={symbol}><Atom node={[symbol, x, y]} radius={11} />
          <text x={x} y={y+23} textAnchor="middle" fontSize="9" fill="#d8e4f2">×{count}</text>
        </g>
      })}
      {!structure && entries.length > 12 && <text x="91" y="129" textAnchor="middle" fontSize="10" fill="#d8e4f2">+{entries.length - 12} в составе</text>}
    </svg>
    <div className="viewer-caption">{caption}</div>
  </div>
}

export function SubjectInfo({ subject }: { subject: Subject | null }) {
  if (!subject) return <>
    <h2>Справочник</h2>
    <p>Откройте таблицу и наведите курсор на карточку, чтобы увидеть свойства элемента.</p>
    <p>Нажмите или перетащите карточку в рабочую область, чтобы добавить элемент.</p>
  </>
  if ('element' in subject) {
    const e = subject.element
    return <>
      <h2>{e.symbol} · {e.nameRu}</h2>
      <dl>
        <dt>Атомный номер</dt><dd>{e.atomicNumber}</dd>
        <dt>Атомная масса</dt><dd>{displayNumber(e.atomicMass)}</dd>
        <dt>Группа / период</dt><dd>{e.group} / {e.period}</dd>
        <dt>Категория</dt><dd>{e.category}</dd>
        <dt>Валентности</dt><dd>{e.commonValencies.join(', ')}</dd>
        <dt>Ст. окисления</dt><dd>{e.commonOxidationStates.map(n => n > 0 ? '+' + n : n).join(', ')}</dd>
        <dt>При 25 °C, 1 атм</dt><dd>{e.physicalState}</dd>
      </dl>
      <p>{e.descriptionRu}</p>
    </>
  }
  const { formula, composition, substance } = subject
  return <>
    <h2>{formatFormula(formula)} {substance && '· ' + substance.nameRu}</h2>
    <dl><dt>Молярная масса</dt><dd>{displayNumber(massDetails(composition).molarMass)} г/моль</dd>
      {substance && <><dt>Категория</dt><dd>{substance.category}</dd><dt>При 25 °C, 1 атм</dt><dd>{substance.physicalState}</dd></>}
    </dl>
    <p>{Object.entries(composition).map(([symbol, count]) => `${symbol} × ${count}`).join(' · ')}</p>
    <p>{substance?.descriptionRu ?? 'Вещество не найдено в базе данных DEMO.'}</p>
  </>
}
