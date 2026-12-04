import type { AgentRow, Snapshot, Stage, ToolCategory } from '../types'
import { combine, FRAME_MS, flowOf, rails, verticalStub } from './current'
import type { Flow } from './current'
import type { Family } from './model'
import { MAIN, currentStage, family, formatDuration, formatTokens, modelLabel, openSpan, orderedAgents, wikiGate } from './model'
import type { Line } from './screen'
import { blank, center, fit, frame, hjoin, merge, seg, spread, width } from './screen'

export const T = {
  text: '#e6e8ee',
  dim: '#7d8596',
  faint: '#4a5266',
  rule: '#2a3142',
  dot: '#2f3747',
  green: '#5ad39b',
  red: '#f87171',
  amber: '#f5b94a',
  blue: '#62b3ff',
  pink: '#ec7ccb',
  violet: '#a78bfa',
  ink: '#0d1017',
}

export const FAMILY: Record<Family, string> = {
  opus: '#f5b94a',
  sonnet: '#5ad39b',
  haiku: '#62b3ff',
  fable: '#a78bfa',
  other: '#a5afc2',
}

export const CATEGORY: Record<ToolCategory, string> = {
  read: '#62b3ff',
  write: '#f5b94a',
  bash: '#5ad39b',
  agent: '#ec7ccb',
  search: '#2dd4bf',
  web: '#a78bfa',
  other: '#a5afc2',
}

const CATEGORY_LABEL: [ToolCategory, string][] = [
  ['read', 'read'],
  ['write', 'edit'],
  ['bash', 'shell'],
  ['search', 'search'],
  ['agent', 'agents'],
  ['web', 'web'],
]

export const SPINNER = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const STAGES: { key: Stage; label: string }[] = [
  { key: 'explore', label: 'explore' },
  { key: 'edit', label: 'edit' },
  { key: 'test', label: 'test' },
  { key: 'research', label: 'research' },
  { key: 'delegate', label: 'delegate' },
  { key: 'review', label: 'review' },
  { key: 'ship', label: 'ship' },
]
const EFFORT_LEVEL: Record<string, number> = { low: 1, medium: 2, high: 3, xhigh: 4, max: 5 }
const WIKI_DIR = 'docs/'

const famColor = (model: string | undefined): string => FAMILY[family(model)]
const modelTag = (model: string | undefined): string => (model ? modelLabel(model).toLowerCase() : '—')
const tokensOf = (row: AgentRow | undefined): number => (row ? row.tokensIn + row.tokensOut : 0)
export const spinAt = (now: number): string => SPINNER[Math.floor(now / 1000) % SPINNER.length] ?? '•'
export const fmtUsd = (n: number | undefined): string => (n === undefined ? '—' : n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`)

function effortMeter(effort: string | undefined, color: string): Line {
  const level = effort ? (EFFORT_LEVEL[effort] ?? 0) : 0
  return [seg('█'.repeat(level), color), seg('░'.repeat(5 - level), T.dot)]
}

function bar(value: number, max: number, size: number, color: string): Line {
  const full = max > 0 ? Math.max(value > 0 ? 1 : 0, Math.round((value / max) * size)) : 0
  return [seg('[', T.faint), seg('█'.repeat(Math.min(size, full)), color), seg('·'.repeat(Math.max(0, size - full)), T.dot), seg(']', T.faint)]
}

function mainBox(s: Snapshot, main: AgentRow, w: number, spin: string): Line[] {
  const color = famColor(main.model)
  const live = main.status === 'running'
  const span = openSpan(s, MAIN)
  const doing: Line = span
    ? [seg(`${spin} `, T.green), seg(span.tool, CATEGORY[span.category], true), seg(' │ ', T.faint), seg(span.detail, T.text)]
    : live
      ? [seg(`${spin} thinking`, T.green), seg(` │ ${main.steps} steps`, T.dim)]
      : [seg('waiting for you', T.dim), seg(` │ ${main.steps} steps`, T.faint)]
  const body: Line[] = [
    [seg(main.model ? modelLabel(main.model) : 'Main', color, true), seg(' · main · plans and decides', T.text)],
    [
      seg('effort ', T.text),
      ...effortMeter(main.effort, color),
      seg(` ${main.effort ?? '—'}`, T.text, true),
      seg(` · turn ${s.turns + (live ? 1 : 0)} · ${formatTokens(tokensOf(main))} tok`, T.dim),
    ],
    doing,
  ]
  if (s.advisor.length > 0) {
    const adv = s.advisorModel ? modelLabel(s.advisorModel) : 'advisor'
    body.push([seg('◆ ', FAMILY[family(s.advisorModel ?? 'fable')]), seg(`advisor ${adv}`, FAMILY[family(s.advisorModel ?? 'fable')], true), seg(` · ${s.advisor.length} ${s.advisor.length === 1 ? 'call' : 'calls'}`, T.dim)])
  }
  return frame(body.map(l => center(l, w - 4)), w, { color })
}

function toolsBox(s: Snapshot, w: number): Line[] {
  const inner = w - 4
  const rows = Object.entries(s.toolStats)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 5)
  const max = rows[0]?.[1].n ?? 1
  const calls = Object.values(s.toolStats).reduce((n, st) => n + st.n, 0)
  const fails = Object.values(s.toolStats).reduce((n, st) => n + st.fails, 0)
  const catOf = new Map(s.spans.map(sp => [sp.tool, sp.category]))
  const nameW = 11
  const barW = Math.max(8, Math.min(22, Math.floor(inner * 0.3)))
  const body: Line[] = [
    spread([seg('TOOLS', T.blue, true), seg(' · what the agents call most', T.text)], [seg(`${calls} ${calls === 1 ? 'call' : 'calls'}`, T.blue, true)], inner),
    [seg(' '.repeat(nameW + 1)), seg('use'.padEnd(barW + 2), T.faint), seg('   n', T.faint), seg('   ⌀', T.faint), seg('   last target', T.faint)],
  ]
  for (const [tool, st] of rows) {
    const color = CATEGORY[catOf.get(tool) ?? 'other']
    const avg = st.done > 0 ? formatDuration(st.totalMs / st.done) : '…'
    body.push([
      seg(tool.slice(0, nameW).padEnd(nameW), color, true),
      seg(' '),
      ...bar(st.n, max, barW, color),
      seg(String(st.n).padStart(4), T.blue),
      seg(avg.padStart(6), T.dim),
      seg(' -> ', T.faint),
      seg(st.lastDetail, st.lastFailed ? T.red : T.text),
    ])
  }
  if (rows.length === 0) body.push([seg('no calls yet', T.faint)])
  body.push([
    seg('failures ', T.blue),
    seg(String(fails), fails ? T.red : T.green, true),
    seg(s.slowest ? `  ·  slowest: ${s.slowest.tool} ${formatDuration(s.slowest.ms)}` : '', T.dim),
  ])
  return frame(body, w, { color: T.blue })
}

function delegation(subs: AgentRow[], cols: number, cardW: number, gap: number, w: number, flows: Flow[], phase: number): Line[] {
  if (subs.length === 0) return [center([seg('no delegation yet', T.faint), seg(' · the main session works alone', T.faint)], w)]
  const byModel = new Map<string, number>()
  for (const a of subs) byModel.set(modelTag(a.model), (byModel.get(modelTag(a.model)) ?? 0) + 1)
  const top = [...byModel.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'
  const sample = subs.find(a => modelTag(a.model) === top)
  const running = subs.filter(a => a.status === 'running').length
  const header = center(
    [
      seg('delegate', T.text, true),
      seg(' · ', T.faint),
      seg(top, famColor(sample?.model), true),
      seg(` · effort ${sample?.effort ?? '—'} · `, T.dim),
      seg(`${subs.length} ${subs.length === 1 ? 'job' : 'jobs'}`, T.text),
      seg(running ? ` · ${running} running` : '', T.green),
    ],
    w,
  )
  const shown = Math.min(cols, subs.length)
  const total = shown * cardW + (shown - 1) * gap
  const offset = Math.floor((w - total) / 2)
  const centers = Array.from({ length: shown }, (_, i) => offset + i * (cardW + gap) + Math.floor(cardW / 2))
  const { rail, arrows } = rails(centers, flows.slice(0, shown), 3, phase, w)
  return [header, rail, arrows]
}

function card(s: Snapshot, a: AgentRow, now: number, w: number, spin: string): Line[] {
  const color = famColor(a.model)
  const live = a.status === 'running'
  const inner = w - 4
  const span = live ? openSpan(s, a.id) : undefined
  const status: Line =
    live
      ? [seg('$ ', T.dim), seg(`${spin} running`, T.green, true)]
      : a.status === 'failed'
        ? [seg('$ ', T.dim), seg('failed', T.red, true)]
        : a.status === 'aborted'
          ? [seg('$ ', T.dim), seg('interrupted', T.amber, true)]
          : [seg('$ ', T.dim), seg('done', T.blue)]
  const doing: Line = span ? [seg(span.tool, CATEGORY[span.category], true), seg(` ${span.detail}`, T.dim)] : [seg(a.label, T.faint)]
  const body: Line[] = [
    center([seg(a.name ?? a.type, live ? T.text : T.dim, true)], inner),
    center([seg(modelTag(a.model), color), seg(` · ${a.effort ?? '—'}`, color), seg(a.isBackground ? ' · bg' : ' · sync', T.faint)], inner),
    center(doing, inner),
    center(status, inner),
    center(
      [
        seg('[', T.faint),
        seg(live ? '|' : ' ', T.green),
        seg('] ', T.faint),
        seg(String(a.tools), T.text, true),
        seg(' · ', T.faint),
        seg(formatTokens(tokensOf(a)), T.text, true),
        seg(inner >= 26 ? ' tok · ' : ' · ', T.faint),
        seg(formatDuration((a.endedAt ?? now) - a.startedAt), T.text),
      ],
      inner,
    ),
  ]
  return frame(body, w, { color: live ? color : T.faint, style: live ? 'double' : 'round' })
}

function moneyBox(s: Snapshot, w: number): Line[] {
  const inner = w - 4
  const models = Object.entries(s.tokens)
    .map(([model, t]) => [model, t.input + t.output] as const)
    .sort((a, b) => b[1] - a[1])
  const total = models.reduce((n, [, v]) => n + v, 0)
  const u = s.usage
  const prompt = u.input + u.cacheRead + u.cacheWrite
  const hit = prompt > 0 ? Math.round((u.cacheRead / prompt) * 100) : 0
  const labelW = 12
  const barW = Math.max(8, inner - labelW - 18)
  const body: Line[] = [
    spread(
      [seg(`${formatTokens(total)} tokens`, T.text, true), seg(' · ', T.faint), seg(`cost ${fmtUsd(s.costUsd)}`, T.amber, true)],
      [seg(s.costUsd !== undefined && s.turns > 0 ? `${fmtUsd(s.costUsd / s.turns)} / turn` : '', T.dim)],
      inner,
    ),
  ]
  for (const [model, v] of models.slice(0, 4)) {
    const pct = total > 0 ? Math.round((v / total) * 100) : 0
    body.push([seg(modelTag(model).padEnd(labelW), famColor(model)), ...bar(v, total, barW, famColor(model)), seg(` ${formatTokens(v).padStart(6)}`, famColor(model), true), seg(` ${String(pct).padStart(3)}%`, T.dim)])
  }
  if (models.length === 0) body.push([seg('waiting for the first model reply', T.faint)])
  body.push([seg('cache hit ', T.dim), seg(`${hit}%`, hit >= 60 ? T.green : T.amber, true), seg(' · output ', T.dim), seg(formatTokens(u.output), T.text), seg(' · fresh input ', T.dim), seg(formatTokens(u.input), T.text)])
  return frame(body, w, { color: T.rule, title: [seg('where the tokens go', T.text, true)] })
}

function wikiPanel(s: Snapshot, now: number, w: number, h: number): Line[] {
  const inner = w - 4
  const pages = Object.values(s.wiki)
  const gate = wikiGate(s)
  const total = Math.max(s.wikiTotal ?? 0, pages.length)
  const reads = pages.reduce((n, p) => n + p.reads, 0)
  const writes = pages.reduce((n, p) => n + p.writes, 0)
  const rail = seg(':', T.faint)
  const ask = (q: string): Line => [seg('<> ', T.dim), seg(q, T.dim)]
  const answer = (parts: Line): Line => [rail, seg('  '), ...parts]
  const gateLine: Line =
    gate === 'ok' ? [seg('✓ wiki read before code', T.green)] : gate === 'skipped' ? [seg('✕ code edited without the wiki', T.red, true)] : [seg('… no code edited yet', T.dim)]
  const covW = Math.max(6, inner - 12)
  const covFull = total > 0 ? Math.round((pages.length / total) * covW) : 0
  const head: Line[] = [
    center([seg('WIKI', T.pink, true), seg(' · ', T.faint), seg(WIKI_DIR, T.pink)], inner),
    center([seg(`${total || '?'} pages · memory`, T.dim)], inner),
    [],
    ask('before code'),
    answer(gateLine),
    [rail],
    ask('coverage'),
    answer([seg('█'.repeat(covFull), T.pink), seg('░'.repeat(Math.max(0, covW - covFull)), T.dot), seg(` ${pages.length}/${total || '?'}`, T.text, true)]),
    [rail],
    ask('recent pages'),
  ]
  const tail: Line[] = [
    [],
    spread([seg('reads', T.dim)], [seg(String(reads), T.pink, true)], inner),
    spread([seg('writes', T.dim)], [seg(String(writes), writes ? T.amber : T.pink, true)], inner),
    spread([seg('searches', T.dim)], [seg(String(s.wikiSearches), T.pink, true)], inner),
    [],
    center([seg("the project's memory", T.pink)], inner),
  ]
  const room = Math.max(1, h - 2 - head.length - tail.length)
  const lastTouch = new Map<string, string>()
  for (const mark of s.wikiMarks) lastTouch.set(mark.slug, mark.touch)
  const list: Line[] = [...pages]
    .sort((a, b) => b.lastAt - a.lastAt)
    .slice(0, room)
    .map(p => {
      const wrote = lastTouch.get(p.slug) === 'write'
      const fresh = now - p.lastAt < 5000
      return spread(
        [rail, seg('  '), seg(wrote ? '✎ ' : '◉ ', wrote ? T.amber : T.blue), seg(p.slug, fresh ? T.text : T.dim, fresh)],
        [seg(p.writes ? `✎${p.writes} ◉${p.reads}` : `◉${p.reads}`, T.dim)],
        inner,
      )
    })
  if (list.length === 0) list.push([rail, seg('  none yet', T.faint)])
  while (list.length < room) list.push([rail])
  return frame([...head, ...list.slice(0, room), ...tail], w, { color: T.pink, height: h })
}

function windowText(windowMs: number): string {
  if (windowMs <= 0) return 'whole session'
  return windowMs >= 3_600_000 ? `last ${Math.round(windowMs / 3_600_000)} h` : `last ${Math.round(windowMs / 60_000)} min`
}

function timelineBox(s: Snapshot, now: number, w: number, windowMs: number): Line[] {
  const inner = w - 4
  const t0 = windowMs <= 0 ? s.startedAt : Math.max(s.startedAt, now - windowMs)
  const t1 = Math.max(now, t0 + 1000)
  const spans = s.spans.filter(sp => (sp.end ?? now) >= t0)
  const ids = new Set(spans.map(sp => sp.agentId))
  const main = s.agents[MAIN]
  const agents = [...(main ? [main] : []), ...orderedAgents(s).filter(a => ids.has(a.id) || a.status === 'running')].slice(0, 8)
  const labelW = 11
  const trackW = Math.max(10, inner - labelW - 1)
  const sx = (t: number): number => Math.floor(((Math.max(t0, Math.min(t1, t)) - t0) / (t1 - t0)) * (trackW - 1))
  const seen = new Map<string, number>()
  const body: Line[] = agents.map(a => {
    const cells = Array.from({ length: trackW }, (_, x) => ({ ch: x % 2 === 0 ? '·' : ' ', c: T.dot }))
    for (const sp of spans.filter(v => v.agentId === a.id)) {
      const from = sx(sp.start)
      const to = Math.max(from, sx(sp.end ?? now))
      for (let x = from; x <= to; x++) cells[x] = { ch: sp.outcome === 'running' ? '▓' : '█', c: sp.outcome === 'error' ? T.red : CATEGORY[sp.category] }
    }
    const base = a.id === MAIN ? 'main' : (a.name ?? a.type)
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    const name = n > 1 ? `${base} ${n}` : base
    return merge([seg(name.slice(0, labelW).padEnd(labelW), famColor(a.model), a.status === 'running'), seg('▌', T.blue), ...cells.map(c => seg(c.ch, c.c))])
  })
  const startLabel = windowMs <= 0 ? '0s' : `−${formatDuration(t1 - t0)}`
  const midLabel = windowMs <= 0 ? formatDuration((t1 - t0) / 2) : `−${formatDuration((t1 - t0) / 2)}`
  const axis = Array.from({ length: trackW }, () => '─')
  const put = (x: number, text: string) => [...text].forEach((ch, k) => (axis[x + k] = ch))
  put(1, ` ${startLabel} `)
  put(Math.max(0, Math.floor(trackW / 2) - Math.floor(midLabel.length / 2)), ` ${midLabel} `)
  put(Math.max(0, trackW - 6), ' now ')
  body.push([seg(' '.repeat(labelW), T.faint), seg('└', T.faint), seg(axis.slice(0, trackW).join(''), T.faint)])
  const legend: Line = []
  for (const [k, label] of CATEGORY_LABEL) legend.push(seg('█ ', CATEGORY[k]), seg(`${label}  `, T.dim))
  legend.push(seg('█ ', T.red), seg('failed', T.dim))
  body.push(legend)
  return frame(body, w, { color: T.rule, title: [seg('timeline', T.text, true)], titleRight: [seg(windowText(windowMs), T.dim)] })
}

function filesBox(s: Snapshot, w: number, rows: number): Line[] {
  const files = Object.entries(s.files)
    .sort((a, b) => b[1].lastAt - a[1].lastAt)
    .slice(0, rows)
  const body: Line[] = files.map(([path, st]) => [
    seg(`+${st.added}`.padStart(5), T.green),
    seg(` −${st.removed}`.padEnd(6), T.red),
    seg(path.split('/').pop() ?? path, T.text),
    seg(st.edits > 1 ? ` ×${st.edits}` : '', T.faint),
  ])
  if (body.length === 0) body.push([seg('no file edited yet', T.faint)])
  return frame(body, w, {
    color: T.rule,
    title: [seg('files', T.text, true), seg(' · ', T.faint), seg('diff', T.text, true)],
    titleRight: [seg(`+${s.linesAdded} −${s.linesRemoved}`, T.dim)],
    height: rows + 2,
  })
}

const fmtClock = (ms: number): string => {
  const sec = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

function tailBox(s: Snapshot, w: number, rows: number, spin: string): Line[] {
  const body: Line[] = s.spans.slice(-rows).map(sp => {
    const a = s.agents[sp.agentId]
    const mark = sp.outcome === 'running' ? seg(spin, T.blue) : sp.outcome === 'ok' ? seg('✓', T.green) : seg('✕', T.red)
    const who = sp.agentId === MAIN ? 'main' : (a?.name ?? a?.type ?? '?')
    return [
      seg(`${fmtClock(sp.start - s.startedAt)} `, T.faint),
      seg(who.slice(0, 10).padEnd(10), famColor(a?.model)),
      seg(' '),
      mark,
      seg(' '),
      seg(sp.tool.slice(0, 9).padEnd(9), CATEGORY[sp.category], true),
      seg(' '),
      seg(sp.detail, T.dim),
    ]
  })
  if (body.length === 0) body.push([seg('nothing here yet', T.faint)])
  return frame(body, w, { color: T.rule, title: [seg('tail -f', T.text, true), seg(' session.log', T.text)], height: rows + 2 })
}

export function buildScreen(s: Snapshot, now: number, columns: number, windowMs: number, frameAt: number = now): Line[] {
  const W = Math.max(60, Math.min(200, columns))
  const spin = spinAt(now)
  const main = s.agents[MAIN] ?? Object.values(s.agents)[0]!
  const subs = orderedAgents(s)
  const pages = Object.keys(s.wiki).length
  const gate = wikiGate(s)
  const wikiTotal = Math.max(s.wikiTotal ?? 0, pages)
  const busy = Object.values(s.agents).some(a => a.status === 'running')
  const stage = currentStage(s, now)
  const subModel = subs[0]?.model
  const out: Line[] = []

  out.push(blank(W))
  out.push(
    center(
      [
        seg('AGENTS MONITOR', T.text, true),
        seg(' · ', T.faint),
        seg(`${modelTag(main.model).toUpperCase()} PLANS`, famColor(main.model), true),
        seg(' · ', T.faint),
        subs.length ? seg(`${modelTag(subModel).toUpperCase()} EXECUTES ×${subs.length}`, famColor(subModel), true) : seg('NO SUBAGENTS', T.dim, true),
        seg(' · ', T.faint),
        seg(`WIKI ${pages}/${wikiTotal || '?'}`, T.pink, true),
      ],
      W,
    ),
  )
  out.push([seg('─'.repeat(W), T.rule)])

  const families = new Map<Family, string | undefined>()
  for (const a of [main, ...subs]) if (a.model && !families.has(family(a.model))) families.set(family(a.model), a.effort)
  const legend: Line = []
  for (const [f, effort] of families) legend.push(seg('■ ', FAMILY[f]), seg(`${`${f} ${effort ?? ''}`.trim()}     `, T.dim))
  legend.push(seg('■ ', T.pink), seg('wiki', T.dim))
  out.push(center(legend, W))
  out.push(
    center(
      [
        seg('> ', T.dim),
        seg(`session ${formatDuration(now - s.startedAt)}`, T.text, true),
        seg(` · ${s.turns} ${s.turns === 1 ? 'turn' : 'turns'}`, T.dim),
        seg('        status ', T.dim),
        busy ? seg(`${spin} working`, T.green, true) : seg('idle', T.dim, true),
      ],
      W,
    ),
  )
  out.push(blank(W))

  const makeStrip = (sep: string, short: boolean): Line => {
    const strip: Line = []
    STAGES.forEach((st, i) => {
      if (i > 0) strip.push(seg(sep, T.faint))
      if (st.key === stage) strip.push(seg(` ▶ ${st.label} `, T.ink, true, T.blue))
      else strip.push(seg(short ? String(i + 1) : `${i + 1} ${st.label}`, T.faint))
    })
    return strip
  }
  const strip = [makeStrip('  ·  ', false), makeStrip(' · ', false), makeStrip(' · ', true)].find(l => width(l) <= W) ?? makeStrip(' ', true)
  out.push(center(strip, W))
  out.push(blank(W))

  const twoCols = W >= 84
  const rightW = twoCols ? Math.max(29, Math.min(38, Math.round(W * 0.28))) : W
  const leftW = twoCols ? W - rightW - 2 : W

  const left: Line[] = []
  const mainW = Math.min(leftW - 8, 60)
  const padL = Math.floor((leftW - mainW) / 2)
  for (const l of mainBox(s, main, mainW, spin)) left.push(fit([seg(' '.repeat(padL)), ...l], leftW))
  const clock = Math.max(now, frameAt)
  const phase = Math.floor(frameAt / FRAME_MS)
  const flows = subs.map(a => flowOf(a, clock))
  const trunk = combine(flows)
  const mainFlow: Flow = trunk !== 'idle' ? trunk : main.status === 'running' && openSpan(s, MAIN) ? 'forward' : 'idle'
  left.push(center([seg('●', famColor(main.model), true)], leftW))
  left.push(verticalStub(1, phase, mainFlow, leftW))
  for (const l of toolsBox(s, leftW)) left.push(l)
  left.push(verticalStub(2, phase, trunk, leftW))

  const cols = Math.max(1, Math.min(3, subs.length || 1, Math.floor((leftW + 1) / 22)))
  const gap = 1
  const cardW = Math.floor((leftW - (cols - 1) * gap) / cols)
  for (const l of delegation(subs, cols, cardW, gap, leftW, flows, phase)) left.push(l)
  const shownSubs = subs.slice(0, cols * 2)
  for (let r = 0; r < shownSubs.length; r += cols) {
    const row = shownSubs.slice(r, r + cols).map(a => ({ lines: card(s, a, now, cardW, spin), w: cardW }))
    const used = row.length * cardW + (row.length - 1) * gap
    const offset = Math.floor((leftW - used) / 2)
    for (const l of hjoin(row, gap)) left.push(fit([seg(' '.repeat(offset)), ...l], leftW))
  }
  if (subs.length > shownSubs.length) left.push(center([seg(`+ ${subs.length - shownSubs.length} more subagents`, T.faint)], leftW))
  left.push(blank(leftW))
  for (const l of moneyBox(s, leftW)) left.push(l)

  if (twoCols) {
    const panel = wikiPanel(s, now, rightW, left.length)
    for (const l of hjoin([{ lines: left, w: leftW }, { lines: panel, w: rightW }], 2)) out.push(l)
  } else {
    out.push(...left)
    out.push(...wikiPanel(s, now, W, 26))
  }

  out.push(blank(W))
  out.push(...timelineBox(s, now, W, windowMs))
  out.push(blank(W))

  const tailRows = 7
  if (W >= 90) {
    const fw = Math.floor(W * 0.4)
    out.push(...hjoin([{ lines: filesBox(s, fw, tailRows), w: fw }, { lines: tailBox(s, W - fw - 2, tailRows, spin), w: W - fw - 2 }], 2))
  } else {
    out.push(...filesBox(s, W, 5))
    out.push(...tailBox(s, W, tailRows, spin))
  }
  out.push(blank(W))

  const ctx = s.context?.percent
  const tag = (k: string, v: string, c: string): Line => [seg(`${k} `, T.faint), seg(`[${v}]`, c), seg('  ')]
  out.push(
    fit(
      [
        ...tag('stage', stage ? (STAGES.find(st => st.key === stage)?.label ?? '—') : 'idle', T.blue),
        ...tag(modelTag(main.model).split(' ')[0] ?? 'main', main.effort ?? '—', famColor(main.model)),
        ...tag(subs.length ? (modelTag(subModel).split(' ')[0] ?? 'subagents') : 'subagents', `${subs.length} ${subs.length === 1 ? 'job' : 'jobs'}`, famColor(subModel)),
        ...tag('advisor', String(s.advisor.length), FAMILY[family(s.advisorModel ?? 'fable')]),
        ...tag('wiki', `${pages}/${wikiTotal || '?'} ${gate === 'ok' ? '✓' : gate === 'skipped' ? '✕' : '…'}`, T.pink),
        ...tag('cost', fmtUsd(s.costUsd), T.amber),
        ...tag('ctx', ctx === undefined ? '—' : `${Math.round(ctx)}%`, ctx !== undefined && ctx >= 80 ? T.red : T.green),
      ],
      W,
    ),
  )
  return out.map(l => merge(fit(l, W)))
}
