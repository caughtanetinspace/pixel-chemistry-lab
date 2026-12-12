import type { HistoryEntry, Replay } from '../storage/labStorage'
import { Confirm, copy, type Notify } from './common'

export function History({ entries, remove, clear, reopen, notify }: {
  entries: HistoryEntry[]; remove: (id: string) => void; clear: () => void; reopen: (request: Replay) => void; notify: Notify
}) {
  return <>
    <h2>История действий</h2>
    {!entries.length && <p className="hint">Здесь появятся распознанные вещества, реакции и результаты расчётов.</p>}
    {!!entries.length && <Confirm label="Очистить историю" message="Удалить все записи?" action={clear} />}
    <ol className="history">{entries.map(entry => <li key={entry.id}>
      <details>
        <summary>{entry.label} <time>{new Date(entry.date).toLocaleString('ru-RU')}</time></summary>
        <p>Ввод: {entry.replay.fields.formula ?? entry.replay.fields.reactants ?? entry.replay.fields.equation}</p>
        <div className="history-result">{entry.result}</div>
        <div className="actions">
          <button type="button" onClick={() => reopen(entry.replay)}>Открыть расчёт</button>
          <button type="button" onClick={() => void copy(entry.result, notify)}>Скопировать</button>
          <button type="button" onClick={() => remove(entry.id)}>Удалить запись</button>
        </div>
      </details>
    </li>)}</ol>
  </>
}
