export type Seg = { t: string; c?: string; b?: boolean; bg?: string }
export type Line = Seg[]

export const seg = (t: string, c?: string, b?: boolean, bg?: string): Seg => ({ t, c, b, bg })

const chars = (s: string): string[] => [...s]

export const width = (line: Line): number => line.reduce((n, s) => n + chars(s.t).length, 0)

export function fit(line: Line, w: number): Line {
  const out: Line = []
  let left = w
  for (const s of line) {
    if (left <= 0) break
    const cs = chars(s.t)
    if (cs.length <= left) {
      out.push(s)
      left -= cs.length
    } else {
      out.push({ ...s, t: left > 1 ? `${cs.slice(0, left - 1).join('')}…` : '…' })
      left = 0
    }
  }
  if (left > 0) out.push({ t: ' '.repeat(left) })
  return out
}

export function center(line: Line, w: number): Line {
  const lw = width(line)
  if (lw >= w) return fit(line, w)
  const before = Math.floor((w - lw) / 2)
  return fit([{ t: ' '.repeat(before) }, ...line], w)
}

export function right(line: Line, w: number): Line {
  const lw = width(line)
  return lw >= w ? fit(line, w) : [{ t: ' '.repeat(w - lw) }, ...line]
}

export const spread = (leftPart: Line, rightPart: Line, w: number): Line => {
  const gap = w - width(leftPart) - width(rightPart)
  return gap >= 1 ? [...leftPart, { t: ' '.repeat(gap) }, ...rightPart] : fit([...leftPart, { t: ' ' }, ...rightPart], w)
}

export const blank = (w: number): Line => [{ t: ' '.repeat(w) }]

export type FrameStyle = 'round' | 'double'

const GLYPHS = {
  round: { tl: '╭', tr: '╮', bl: '╰', br: '╯', h: '─', v: '│', lt: '┤', rt: '├' },
  double: { tl: '╔', tr: '╗', bl: '╚', br: '╝', h: '═', v: '║', lt: '╡', rt: '╞' },
} as const

export type FrameOptions = {
  title?: Line
  titleRight?: Line
  color: string
  style?: FrameStyle
  height?: number
  padX?: number
}

export function frame(body: Line[], w: number, o: FrameOptions): Line[] {
  const g = GLYPHS[o.style ?? 'round']
  const padX = o.padX ?? 1
  const inner = w - 2 - padX * 2
  let top: Line
  if (o.title) {
    const title: Line = [seg(`${g.lt} `, o.color), ...o.title, seg(` ${g.rt}`, o.color)]
    const rightTitle: Line = o.titleRight ? [seg(`${g.lt} `, o.color), ...o.titleRight, seg(` ${g.rt}`, o.color)] : []
    const fill = Math.max(0, w - 2 - width(title) - width(rightTitle) - (o.titleRight ? 2 : 1))
    top = [seg(`${g.tl}${g.h}`, o.color), ...title, seg(g.h.repeat(fill), o.color), ...rightTitle, seg(o.titleRight ? `${g.h}${g.tr}` : g.tr, o.color)]
    top = fit(top, w)
  } else {
    top = [seg(`${g.tl}${g.h.repeat(w - 2)}${g.tr}`, o.color)]
  }
  const rows = [...body]
  while (o.height !== undefined && rows.length < o.height - 2) rows.push([])
  const lines = rows.slice(0, o.height !== undefined ? o.height - 2 : rows.length).map(row => [
    seg(g.v, o.color),
    seg(' '.repeat(padX)),
    ...fit(row, inner),
    seg(' '.repeat(padX)),
    seg(g.v, o.color),
  ])
  return [top, ...lines, [seg(`${g.bl}${g.h.repeat(w - 2)}${g.br}`, o.color)]]
}

export function hjoin(blocks: { lines: Line[]; w: number }[], gap = 1): Line[] {
  const height = Math.max(...blocks.map(b => b.lines.length))
  const out: Line[] = []
  for (let i = 0; i < height; i++) {
    const row: Line = []
    blocks.forEach((b, k) => {
      if (k > 0 && gap > 0) row.push({ t: ' '.repeat(gap) })
      row.push(...fit(b.lines[i] ?? [], b.w))
    })
    out.push(row)
  }
  return out
}

export function indent(lines: Line[], by: number, w: number): Line[] {
  return lines.map(l => fit([{ t: ' '.repeat(by) }, ...l], w))
}

export function merge(line: Line): Line {
  const out: Line = []
  for (const s of line) {
    const last = out[out.length - 1]
    if (last && last.c === s.c && last.b === s.b && last.bg === s.bg) out[out.length - 1] = { ...last, t: last.t + s.t }
    else out.push(s)
  }
  return out
}

export const plain = (lines: Line[]): string[] => lines.map(l => l.map(s => s.t).join(''))
