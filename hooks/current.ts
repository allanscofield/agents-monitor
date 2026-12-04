import type { AgentRow } from '../types'
import type { Line } from './screen'
import { seg } from './screen'

export type Flow = 'forward' | 'back' | 'idle'

export const FRAME_MS = 110
export const RETURN_MS = 6000
const PACKET_EVERY = 6

const PALETTE = {
  forward: { base: '#245c43', trail: '#3fbf86', glow: '#8ff0c3', head: '#f2fff9' },
  back: { base: '#22456b', trail: '#3d8fe0', glow: '#9fd0ff', head: '#f3f9ff' },
  idle: { base: '#2f3747', trail: '#2f3747', glow: '#2f3747', head: '#2f3747' },
} as const

export function flowOf(a: AgentRow, now: number): Flow {
  if (a.status === 'running') return 'forward'
  if ((a.status === 'done' || a.status === 'failed') && a.endedAt !== undefined && now - a.endedAt < RETURN_MS) return 'back'
  return 'idle'
}

export function combine(flows: Flow[]): Flow {
  if (flows.includes('forward')) return 'forward'
  if (flows.includes('back')) return 'back'
  return 'idle'
}

export const isFlowing = (agents: AgentRow[], now: number): boolean => agents.some(a => flowOf(a, now) !== 'idle')

type Level = 'head' | 'glow' | 'trail' | 'base'

export function level(distance: number, phase: number, flow: Flow): Level {
  if (flow === 'idle') return 'base'
  const k = flow === 'forward' ? (((phase - distance) % PACKET_EVERY) + PACKET_EVERY) % PACKET_EVERY : (((phase + distance) % PACKET_EVERY) + PACKET_EVERY) % PACKET_EVERY
  return k === 0 ? 'head' : k === 1 ? 'glow' : k === 2 ? 'trail' : 'base'
}

const crackle = (distance: number, phase: number): boolean => ((distance * 7919 + phase * 104729) % 23) === 0

export function wire(glyphs: { base: string; lit: string; head: string }, distance: number, phase: number, flow: Flow) {
  const l = level(distance, phase, flow)
  const p = PALETTE[flow]
  if (l === 'head') return seg(glyphs.head, p.head, true)
  if (l === 'glow') return seg(glyphs.lit, p.glow, true)
  if (l === 'trail') return seg(glyphs.lit, p.trail)
  if (flow !== 'idle' && crackle(distance, phase)) return seg(glyphs.lit, p.trail)
  return seg(glyphs.base, p.base)
}

const VERTICAL = { base: '┆', lit: '┃', head: '┃' }
const HORIZONTAL = { base: '─', lit: '━', head: '━' }

export function verticalStub(distance: number, phase: number, flow: Flow, w: number): Line {
  const at = Math.floor((w - 1) / 2)
  return [seg(' '.repeat(at)), wire(VERTICAL, distance, phase, flow), seg(' '.repeat(Math.max(0, w - at - 1)))]
}

export function rails(centers: number[], flows: Flow[], startDistance: number, phase: number, w: number): { rail: Line; arrows: Line } {
  const junction = Math.floor((w - 1) / 2)
  const lo = Math.min(junction, ...centers)
  const hi = Math.max(junction, ...centers)
  const rail: Line = []
  const arrows: Line = []
  for (let x = 0; x < w; x++) {
    if (x < lo || x > hi) {
      rail.push(seg(' '))
    } else {
      const covering = centers.map((c, i) => ({ c, f: flows[i] ?? 'idle' })).filter(({ c }) => (c >= junction ? x >= junction && x <= c : x <= junction && x >= c))
      const flow = combine(covering.map(v => v.f))
      const d = startDistance + Math.abs(x - junction)
      const centerIndex = centers.indexOf(x)
      if (centerIndex >= 0) {
        const f = flows[centerIndex] ?? 'idle'
        const l = level(d, phase, f)
        rail.push(seg('●', l === 'head' || l === 'glow' ? PALETTE[f].head : f === 'idle' ? PALETTE.idle.base : PALETTE[f].trail, f !== 'idle'))
      } else if (x === junction) {
        rail.push(wire({ base: '┴', lit: '┻', head: '┻' }, d, phase, flow))
      } else {
        rail.push(wire(HORIZONTAL, d, phase, flow))
      }
    }
    const centerIndex = centers.indexOf(x)
    if (centerIndex >= 0) {
      const f = flows[centerIndex] ?? 'idle'
      const d = startDistance + Math.abs(x - junction) + 1
      const l = level(d, phase, f)
      const color = f === 'idle' ? PALETTE.idle.base : l === 'head' || l === 'glow' ? PALETTE[f].head : PALETTE[f].trail
      arrows.push(seg(f === 'back' ? '▲' : '▼', color, f !== 'idle'))
    } else {
      arrows.push(seg(' '))
    }
  }
  return { rail, arrows }
}
