import { defaults, labelOf, type ListParam, type NumberParam, type Param, type Schema } from './tools/params'

type OnChange = (path: string[], value: unknown) => void

/** Controls for a params schema; groups become collapsible sections. */
export function ParamsPanel({ schema, values, onChange }: { schema: Schema; values: any; onChange: OnChange }) {
  return (
    <div className="params-fields">
      {Object.entries(schema).map(([key, param]) => (
        <Field key={key} path={[key]} name={key} param={param} value={values[key]} onChange={onChange} />
      ))}
    </div>
  )
}

function Field({ path, name, param, value, onChange }: { path: string[]; name: string; param: Param; value: any; onChange: OnChange }) {
  const label = labelOf(name, param)
  const set = (v: unknown) => onChange(path, v)

  if (param.kind === 'group') {
    return (
      <details className="params-group" open={!param.collapsed}>
        <summary title={param.hint}>{label}</summary>
        {Object.entries(param.params as Schema).map(([key, child]) => (
          <Field key={key} path={[...path, key]} name={key} param={child} value={value[key]} onChange={onChange} />
        ))}
      </details>
    )
  }

  if (param.kind === 'list') return <List path={path} label={label} param={param} items={value} onChange={onChange} />

  return (
    <label className="params-row" title={param.hint}>
      <span className="params-label">{label}</span>
      {param.kind === 'number' && <NumberInput param={param} value={value} set={set} />}
      {param.kind === 'select' && (
        <select value={value} onChange={(e) => set(e.target.value)}>
          {Object.entries(param.options as Record<string, string>).map(([k, text]) => (
            <option key={k} value={k}>
              {text}
            </option>
          ))}
        </select>
      )}
      {param.kind === 'boolean' && <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />}
      {param.kind === 'color' && <input type="color" value={value} onChange={(e) => set(e.target.value)} />}
    </label>
  )
}

function NumberInput({ param, value, set }: { param: NumberParam; value: number; set: (v: number) => void }) {
  const step = param.step ?? (param.max - param.min) / 100
  const change = (s: string) => {
    const v = parseFloat(s)
    if (Number.isFinite(v)) set(v)
  }
  return (
    <span className="params-number">
      <input type="range" min={param.min} max={param.max} step={step} value={value} onChange={(e) => change(e.target.value)} />
      <input type="number" min={param.min} max={param.max} step={step} value={value} onChange={(e) => change(e.target.value)} />
      {param.dice && (
        <button
          type="button"
          title="Random"
          onClick={() => set(Math.floor(param.min + Math.random() * (param.max - param.min + 1)))}
        >
          ⚄
        </button>
      )}
    </span>
  )
}

/** One collapsible section per item, each removable, and an Add button that copies the last item. */
function List({ path, label, param, items, onChange }: { path: string[]; label: string; param: ListParam; items: any[]; onChange: OnChange }) {
  const name = param.itemLabel ?? 'Item'
  const canAdd = items.length < (param.max ?? Infinity)
  const canRemove = items.length > (param.min ?? 0)
  return (
    <details className="params-group" open>
      <summary title={param.hint}>
        {label} <span className="params-count">{items.length}</span>
      </summary>
      {items.map((item, i) => (
        <details key={i} className="params-group params-item" open>
          <summary>
            {name} {i + 1}
            {canRemove && (
              <button
                type="button"
                className="params-remove"
                title={`Remove ${name.toLowerCase()} ${i + 1}`}
                onClick={(e) => {
                  e.preventDefault() // don't toggle the section
                  onChange(path, items.filter((_, k) => k !== i))
                }}
              >
                ×
              </button>
            )}
          </summary>
          {Object.entries(param.item).map(([key, child]) => (
            <Field key={key} path={[...path, String(i), key]} name={key} param={child} value={item[key]} onChange={onChange} />
          ))}
        </details>
      ))}
      {canAdd && (
        <button
          type="button"
          className="params-add"
          onClick={() => onChange(path, [...items, items.length ? { ...items[items.length - 1] } : defaults(param.item)])}
        >
          + Add {name.toLowerCase()}
        </button>
      )}
    </details>
  )
}
