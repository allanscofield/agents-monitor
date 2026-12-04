import type { Elements } from 'claude-code'
import type { Snapshot } from '../types'
import { buildScreen, CATEGORY, FAMILY, T, fmtUsd, spinAt } from './layout'
import { MAIN, family, formatDuration, formatTokens, modelLabel, openSpan, orderedAgents, wikiGate } from './model'
import type { Line } from './screen'

type Term = Elements['terminal']

export const COMPACT_BELOW_ROWS = 20

export function pad(text: string, width: number): string {
  if (text.length >= width) return text.slice(0, Math.max(1, width - 2)) + '… '
  return text + ' '.repeat(width - text.length)
}

function renderLines(els: Term, lines: Line[]) {
  const { Text } = els
  return lines.map((line, i) => (
    <Text key={`l${i}`} wrap="truncate-end">
      {line.map(part => (
        <Text color={part.c} bold={part.b} backgroundColor={part.bg}>
          {part.t}
        </Text>
      ))}
    </Text>
  ))
}

export function terminalView(els: Term, s: Snapshot, now: number, columns: number, rows: number, windowMs: number, frameAt = 0) {
  if (rows < COMPACT_BELOW_ROWS) return compactView(els, s, now, columns, rows)
  const { Box } = els
  const lines = buildScreen(s, now, Math.max(60, columns - 1), windowMs, Math.max(frameAt, now))
  return <Box flexDirection="column">{renderLines(els, lines)}</Box>
}

export function compactView(els: Term, s: Snapshot, now: number, columns: number, rows: number) {
  const { Box, Text } = els
  const width = Math.max(30, columns - 1)
  const main = s.agents[MAIN]
  const calls = Object.values(s.toolStats).reduce((n, st) => n + st.n, 0)
  const fails = Object.values(s.toolStats).reduce((n, st) => n + st.fails, 0)
  const ctx = s.context?.percent
  const ctxColor = (ctx ?? 0) >= 80 ? T.red : (ctx ?? 0) >= 55 ? T.amber : T.green
  const busy = Object.values(s.agents).some(a => a.status === 'running')
  const spin = spinAt(now)
  const gate = wikiGate(s)
  const pages = Object.keys(s.wiki).length
  const wikiTotal = Math.max(s.wikiTotal ?? 0, pages)
  const tokens = s.usage.input + s.usage.output + s.usage.cacheRead + s.usage.cacheWrite
  const room = Math.max(1, rows - 3)
  const agents = [...(main ? [main] : []), ...orderedAgents(s)].slice(0, Math.max(1, Math.min(6, room - 1)))
  const recent = s.spans.slice(-Math.max(1, room - agents.length)).reverse()
  const full = Math.round((Math.max(0, Math.min(100, ctx ?? 0)) / 100) * 8)

  return (
    <Box flexDirection="column" width={width}>
      <Text wrap="truncate-end">
        <Text bold>AGENTS MONITOR</Text>
        <Text color={T.faint}> · </Text>
        <Text bold color={FAMILY[family(main?.model)]}>{main?.model ? modelLabel(main.model) : '—'}</Text>
        <Text color={T.faint}> · </Text>
        <Text color={busy ? T.green : T.dim}>{busy ? `${spin} working` : '○ idle'}</Text>
        <Text color={T.dim}> · {formatDuration(now - s.startedAt)} · </Text>
        <Text color={T.faint}>a taller pane shows the full view</Text>
      </Text>
      <Text wrap="truncate-end">
        <Text color={T.amber} bold>{fmtUsd(s.costUsd)}</Text>
        <Text color={T.faint}>  ctx </Text>
        <Text color={ctxColor}>{'█'.repeat(full)}</Text>
        <Text color={T.dot}>{'░'.repeat(8 - full)}</Text>
        <Text> {ctx === undefined ? '—' : `${Math.round(ctx)}%`}</Text>
        <Text color={T.faint}>  tok </Text>
        <Text>{formatTokens(tokens)}</Text>
        <Text color={T.faint}>  calls </Text>
        <Text color={fails ? T.red : T.text}>{calls}{fails ? ` (${fails}✕)` : ''}</Text>
        <Text color={T.faint}>  wiki </Text>
        <Text color={gate === 'ok' ? T.green : gate === 'skipped' ? T.red : T.dim}>{pages}/{wikiTotal || '?'} {gate === 'ok' ? '✓' : gate === 'skipped' ? '✕' : '…'}</Text>
      </Text>
      {agents.map(a => {
        const live = a.status === 'running'
        const span = live ? openSpan(s, a.id) : undefined
        return (
          <Text key={a.id} wrap="truncate-end">
            <Text color={FAMILY[family(a.model)]}>{live ? '●' : '○'} </Text>
            <Text bold={live} color={live ? T.text : T.dim}>{pad(a.id === MAIN ? 'main' : a.label, 22)}</Text>
            <Text color={FAMILY[family(a.model)]}>{pad(a.model ? modelLabel(a.model).toLowerCase() : '—', 10)}</Text>
            <Text color={live ? T.green : T.dim}>{live ? `${spin} ` : a.status === 'done' ? '✓ ' : a.status === 'failed' ? '✕ ' : '· '}</Text>
            {span ? (
              <Text>
                <Text bold color={CATEGORY[span.category]}>{span.tool}</Text>
                <Text color={T.dim}> {span.detail}</Text>
              </Text>
            ) : (
              <Text color={T.faint}>{a.tools} calls · {formatTokens(a.tokensIn + a.tokensOut)} tok</Text>
            )}
          </Text>
        )
      })}
      {recent.map((sp, i) => (
        <Text key={`r${i}`} wrap="truncate-end">
          <Text color={T.faint}>  {sp.outcome === 'running' ? spin : sp.outcome === 'ok' ? '✓' : '✕'} </Text>
          <Text color={CATEGORY[sp.category]}>{sp.tool}</Text>
          <Text color={T.faint}> {sp.detail}</Text>
        </Text>
      ))}
    </Box>
  )
}
