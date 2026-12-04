/** Plain parameters for sketches that don't use Theatre (no keyframes, no timeline).
 *  A schema describes the controls; `ParamsPanel` renders it and `Values<S>` types what
 *  `draw` receives. Values are kept per sketch in localStorage. */

import { SIZE_LABELS, type PaperSize } from './paper'

interface Base {
  label?: string // defaults to the key, "minLength" -> "Min length"
  hint?: string // tooltip
}
export interface NumberParam extends Base {
  kind: 'number'
  default: number
  min: number
  max: number
  step?: number
  dice?: boolean // show a button that picks a random integer (seeds)
}
export interface SelectParam<T extends string = string> extends Base {
  kind: 'select'
  default: T
  options: Record<T, string>
}
export interface BooleanParam extends Base {
  kind: 'boolean'
  default: boolean
}
export interface ColorParam extends Base {
  kind: 'color'
  default: string // #rrggbb
}
export interface GroupParam<S extends Schema = Schema> extends Base {
  kind: 'group'
  params: S
  collapsed?: boolean
}
/** A variable number of items sharing one schema, with add / remove buttons. */
export interface ListParam<S extends Schema = Schema> extends Base {
  kind: 'list'
  item: S
  default: Values<S>[]
  itemLabel?: string // "Stroke" -> "Stroke 1", "Stroke 2", ...
  min?: number
  max?: number
}
export type Param = NumberParam | SelectParam<any> | BooleanParam | ColorParam | GroupParam<any> | ListParam<any>
export type Schema = Record<string, Param>

export type ValueOf<P> = P extends NumberParam
  ? number
  : P extends SelectParam<infer T>
    ? T
    : P extends BooleanParam
      ? boolean
      : P extends ColorParam
        ? string
        : P extends GroupParam<infer S>
          ? Values<S>
          : P extends ListParam<infer S>
            ? Values<S>[]
            : never
export type Values<S extends Schema> = { [K in keyof S]: ValueOf<S[K]> }

type Opts<P> = Omit<P, 'kind' | 'default'>

export const p = {
  number: (def: number, o: Opts<NumberParam>): NumberParam => ({ kind: 'number', default: def, ...o }),
  int: (def: number, o: Opts<NumberParam>): NumberParam => ({ kind: 'number', default: def, step: 1, ...o }),
  select: <const T extends string>(def: NoInfer<T>, options: Record<T, string>, o: Base = {}): SelectParam<T> => ({
    kind: 'select',
    default: def,
    options,
    ...o,
  }),
  boolean: (def: boolean, o: Base = {}): BooleanParam => ({ kind: 'boolean', default: def, ...o }),
  color: (def: string, o: Base = {}): ColorParam => ({ kind: 'color', default: def, ...o }),
  list: <S extends Schema>(item: S, def: Values<S>[], o: Base & { itemLabel?: string; min?: number; max?: number } = {}): ListParam<S> => ({
    kind: 'list',
    item,
    default: def,
    ...o,
  }),
  group: <S extends Schema>(params: S, o: Base & { collapsed?: boolean } = {}): GroupParam<S> => ({
    kind: 'group',
    params,
    ...o,
  }),
}

export const labelOf = (key: string, param: Param) =>
  param.label ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace(/ ([A-Z])/g, (_, c) => ` ${c.toLowerCase()}`)

export function defaults<S extends Schema>(schema: S): Values<S> {
  return Object.fromEntries(
    Object.entries(schema).map(([k, param]) => [k, param.kind === 'group' ? defaults(param.params) : param.default]),
  ) as Values<S>
}

/** Saved values laid over the defaults, dropping anything the schema no longer accepts. */
export function sanitize<S extends Schema>(schema: S, saved: unknown): Values<S> {
  const src = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(schema).map(([k, param]) => {
      const v = src[k]
      switch (param.kind) {
        case 'group':
          return [k, sanitize(param.params, v)]
        case 'list': {
          const items = Array.isArray(v) ? v.map((item) => sanitize(param.item, item)) : param.default
          return [k, items.slice(0, param.max ?? Infinity).length >= (param.min ?? 0) ? items.slice(0, param.max ?? Infinity) : param.default]
        }
        case 'number':
          return [k, typeof v === 'number' && Number.isFinite(v) ? v : param.default]
        case 'select':
          return [k, typeof v === 'string' && v in param.options ? v : param.default]
        case 'boolean':
          return [k, typeof v === 'boolean' ? v : param.default]
        case 'color':
          return [k, typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : param.default]
      }
    }),
  ) as Values<S>
}

/** Immutable update of one value at a key path. */
export function setIn<T>(obj: T, path: string[], value: unknown): T {
  if (!path.length) return value as T
  const [head, ...rest] = path
  if (Array.isArray(obj)) {
    const copy = obj.slice()
    copy[Number(head)] = setIn(copy[Number(head)], rest, value)
    return copy as T
  }
  const o = obj as Record<string, unknown>
  return { ...o, [head]: setIn(o[head], rest, value) } as T
}

export const loadValues = <S extends Schema>(id: string, schema: S): Values<S> => {
  try {
    return sanitize(schema, JSON.parse(localStorage.getItem(`params:${id}`) ?? 'null'))
  } catch {
    return defaults(schema)
  }
}
export const saveValues = (id: string, values: unknown) => localStorage.setItem(`params:${id}`, JSON.stringify(values))

/** The shared page and colour groups, matching `pageProps` / `colorProps` for Theatre sketches. */
export const pageParams = () =>
  p.group({
    size: p.select<PaperSize>('a4', SIZE_LABELS),
    landscape: p.boolean(false),
    margin: p.number(15, { min: 0, max: 50, step: 0.5, hint: 'mm' }),
    width: p.number(200, { min: 10, max: 2000, step: 1, hint: 'mm, custom size only' }),
    height: p.number(200, { min: 10, max: 2000, step: 1, hint: 'mm, custom size only' }),
  })

export const colorParams = () =>
  p.group(
    {
      background: p.color('#ffffff'),
      ink: p.color('#111111'),
    },
    { collapsed: true },
  )
