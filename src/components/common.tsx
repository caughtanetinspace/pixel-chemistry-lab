import { useState } from 'react'
import { quantities, type Amount, type Quantity } from '../chemistry/calculations'

export const displayNumber = (n: number) => Intl.NumberFormat('ru', {
  maximumSignificantDigits: 8,
  notation: n !== 0 && (Math.abs(n) < 0.0001 || Math.abs(n) >= 1e8) ? 'scientific' : 'standard',
}).format(n)

export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить операцию.'
export type Notify = (message: string) => void
export async function copy(value: string, notify: Notify) {
  try {
    await navigator.clipboard.writeText(value)
    notify('Результат скопирован.')
  } catch {
    notify('Буфер обмена недоступен. Выделите текст и скопируйте вручную.')
  }
}

export const defaultAmount: Amount = { value: '', kind: 'mass', unit: 'г' }
export function AmountInputs({ amount, onChange, label = 'Значение', particles = false }: {
  amount: Amount; onChange: (value: Amount) => void; label?: string; particles?: boolean
}) {
  const available: Quantity[] = particles ? ['mass', 'moles', 'particles'] : ['mass', 'moles']
  return <div className="amount-row">
    <select aria-label={label + ' — известная величина'} value={amount.kind} onChange={event => {
      const kind = event.target.value as Quantity
      const defaultUnit = { mass: 'г', moles: 'моль', particles: 'частиц' }[kind]
      onChange({ ...amount, kind, unit: defaultUnit })
    }}>
      {available.map(kind => <option key={kind} value={kind}>{quantities[kind].label}</option>)}
    </select>
    <input aria-label={label} inputMode="decimal" placeholder="0,00" maxLength={40} value={amount.value}
      onChange={event => onChange({ ...amount, value: event.target.value })} />
    <select aria-label={label + ' — единица'} value={amount.unit} onChange={event => onChange({ ...amount, unit: event.target.value })}>
      {Object.keys(quantities[amount.kind].units).map(unit => <option key={unit}>{unit}</option>)}
    </select>
  </div>
}

export function Confirm({ label, message, action }: { label: string; message: string; action: () => void }) {
  const [confirm, setConfirm] = useState(false)
  if (!confirm) return <button type="button" onClick={() => setConfirm(true)}>{label}</button>
  return <span className="confirm">
    {message} <button type="button" onClick={() => { action(); setConfirm(false) }}>Да</button>
    <button type="button" onClick={() => setConfirm(false)}>Отмена</button>
  </span>
}
