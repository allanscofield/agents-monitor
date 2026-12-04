import { describe, expect, test } from 'claude-code/testing'

import * as model from '../hooks/model'
import { buildScreen } from '../hooks/layout'
import { plain, width } from '../hooks/screen'

const T0 = 1_760_000_000_000
const OPUS = 'claude-opus-5-5'
const HAIKU = 'claude-haiku-5-5'

function session() {
  let s = model.emptySnapshot(T0)
  s = model.applyTurnStart(s, T0)
  s = model.applyStep(s, { at: T0 + 500, model: OPUS, effort: 'high', answer: '', usage: { model: OPUS, input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 900, cache_creation_input_tokens: 0 }, advisorCalls: [] })
  s = model.applyToolStart(s, { at: T0 + 1000, tool: 'Read', input: { file_path: '/repo/docs/routing.md' } })
  s = model.applyToolEnd(s, undefined, false, T0 + 1400)
  s = model.applySpawn(s, { at: T0 + 2000, agentId: 'a1', type: 'explorer', description: 'map the module', model: HAIKU })
  s = model.applyToolStart(s, { at: T0 + 2500, agentId: 'a1', tool: 'Grep', input: { pattern: 'View(' } })
  s = model.applyToolStart(s, { at: T0 + 3000, tool: 'Edit', input: { file_path: '/repo/app/main.ts', old_string: 'a', new_string: 'b\nc' } })
  s = model.applyToolEnd(s, undefined, false, T0 + 3500)
  s = model.applyToolStart(s, { at: T0 + 4000, tool: 'Bash', input: { command: 'npm test' } })
  s = model.applyToolEnd(s, undefined, true, T0 + 6000)
  return model.applyWikiTotal(model.applyCost(s, 0.42), 12)
}

describe('stages', () => {
  test('a command maps to the stage it belongs to', () => {
    expect(model.stageOf('Bash', { command: 'npm test' })).toBe('test')
    expect(model.stageOf('Bash', { command: 'git push origin main' })).toBe('ship')
    expect(model.stageOf('Bash', { command: 'git diff' })).toBe('review')
    expect(model.stageOf('Bash', { command: 'ls' })).toBe('explore')
    expect(model.stageOf('Edit', { file_path: 'a.ts' })).toBe('edit')
    expect(model.stageOf('Agent', {})).toBe('delegate')
    expect(model.stageOf('WebSearch', { query: 'x' })).toBe('research')
  })
})

describe('spans and tool stats', () => {
  test('a closed call counts its time, its failure and the slowest call', () => {
    const s = session()
    expect(s.toolStats.Bash).toEqual({ n: 1, totalMs: 2000, done: 1, fails: 1, lastDetail: 'npm test', lastFailed: true })
    expect(s.toolStats.Read?.done).toBe(1)
    expect(s.slowest).toEqual({ tool: 'Bash', ms: 2000 })
    expect(model.openSpan(s, 'a1')?.tool).toBe('Grep')
    expect(model.openSpan(s, model.MAIN)).toBeUndefined()
  })

  test('edits add up their lines per file', () => {
    const s = session()
    expect(s.files['/repo/app/main.ts']).toMatchObject({ added: 2, removed: 1, edits: 1 })
    expect(s.linesAdded).toBe(2)
    expect(s.linesRemoved).toBe(1)
  })

  test('the wiki gate passes when a page was read before the first code edit', () => {
    expect(model.wikiGate(session())).toBe('ok')
    let s = model.emptySnapshot(T0)
    expect(model.wikiGate(s)).toBe('waiting')
    s = model.applyToolStart(s, { at: T0 + 1, tool: 'Write', input: { file_path: '/repo/x.ts', content: 'x' } })
    expect(model.wikiGate(s)).toBe('skipped')
  })
})

describe('terminal screen', () => {
  test('every line has the exact width of the pane', () => {
    for (const columns of [60, 100, 160, 200]) {
      const lines = buildScreen(session(), T0 + 7000, columns, 0)
      for (const line of lines) expect(width(line)).toBe(columns)
    }
  })

  test('the wide screen shows every section side by side with the wiki', () => {
    const text = plain(buildScreen(session(), T0 + 7000, 150, 0)).join('\n')
    for (const part of ['AGENTS MONITOR', 'OPUS 5.5 PLANS', 'HAIKU 5.5 EXECUTES ×1', 'WIKI 1/12', 'TOOLS', 'delegate', 'explorer', 'where the tokens go', 'cost $0.42', 'timeline', 'files', 'tail -f', '✓ wiki read before code', 'routing', 'slowest: Bash 2s']) {
      expect(text).toContain(part)
    }
    const wide = plain(buildScreen(session(), T0 + 7000, 150, 0))
    expect(wide.some(line => line.includes('TOOLS') && line.includes('WIKI'))).toBe(false)
    expect(wide.some(line => line.includes('│') && line.includes('recent pages'))).toBe(true)
  })

  test('nothing internal or in Portuguese leaks into the screen', () => {
    const text = plain(buildScreen(session(), T0 + 7000, 150, 0)).join('\n')
    expect(text).not.toMatch(/collaboration|CLAUDE\.md|sessão|turno|rodando|wiki antes/)
  })
})
