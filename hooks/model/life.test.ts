import { expect, test } from 'claude-code/testing'
import { BEAT } from '../contracts'
import type { Pt } from '../contracts'
import { SLOT_MS, idleActor, idleRoutine, travellersOf } from './ambient'
import type { IdleCtx, Routine } from './ambient'
import { STANDS, YARD, home, resolve, route } from './layout'
import { GOLDEN_BONUS, countErrand, earnGolden, emptyEarn, errandKey, isGolden } from './progress'
import { emptyLive, reduce } from './world'
import type { FarmEvent, WorldCtx } from './world'
import type { Crab, Live, Step } from '../../types'
import { diaryLine } from '../register'

// 2.1's farm life: golden harvests, the build party, the crab diary, and the idle crabs' games.

const T0 = 1_800_000_000_000
const PLAN = 'mcp__ccd_turn__update_plan'
const ctxOf = (coins?: number): WorldCtx => ({ owned: 0, route, resolve, home, yard: YARD, ...(coins === undefined ? {} : { coins }) })
let use = 0
const call = (tool: string, args: Record<string, unknown> = {}): FarmEvent => ({ kind: 'call', tool, args, useId: `u${++use}` })
const result = (tool: string): FarmEvent => ({ kind: 'result', tool, useId: `u${use}`, result: {}, isError: false })
const items = (name: string, status: string) => ({ items: [{ content: name, status }] })

/** One step worked with a single Read, then finished. */
const finish = (name: string, ctx: WorldCtx): Live => {
  let l = emptyLive(T0, home(0))
  const evs: FarmEvent[] = [
    { kind: 'turnStart', turnId: 't1', text: 'go' },
    call(PLAN, { scope: 'first_task', ...items(name, 'in_progress') }), result(PLAN),
    call('Read', { file_path: '/a.ts' }), result('Read'),
    call(PLAN, items(name, 'completed')), result(PLAN),
  ]
  evs.forEach((ev, i) => { l = reduce(l, ev, T0 + i * 1000, ctx) })
  return l
}

// ---- golden harvests ----

test('about one harvest in twenty is golden, decided by the step alone', async () => {
  const step = (k: number): Step => ({ id: `n:0:Step ${k}`, name: `Step ${k}`, status: 'completed', calls: 3, startedAt: T0 })
  const golden = Array.from({ length: 4000 }, (_, k) => isGolden(step(k))).filter(Boolean).length
  expect(golden).toBeGreaterThan(130)
  expect(golden).toBeLessThan(270)
  expect(isGolden(step(7))).toBe(isGolden(step(7)))
  expect(isGolden({ ...step(7), calls: 0 })).toBe(false)
  expect(earnGolden(emptyEarn(T0))).toMatchObject({ coins: GOLDEN_BONUS, golden: 1 })
})

test('a golden harvest pays its bonus on the same crate, shines at the row and leaves a gold crate flag', async () => {
  let name = ''
  let l: Live | undefined
  for (let k = 0; k < 400 && !name; k++) {
    const m = finish(`Golden ${k}`, ctxOf())
    if (m.plan.steps[0]?.golden) { name = `Golden ${k}`; l = m }
  }
  expect(name).not.toBe('')
  const plain = (() => { for (let k = 0; k < 50; k++) { const m = finish(`Plain ${k}`, ctxOf()); if (!m.plan.steps[0]?.golden) return m } return undefined })()
  if (!l || !plain) throw new Error('no farms')
  expect(l.earn.golden).toBe(1)
  expect(l.earn.coins - plain.earn.coins).toBe(GOLDEN_BONUS)
  expect(l.fx.map(f => f.kind).sort()).toEqual(['coins', 'golden'])
  // The coins on the crate carry the bonus, so the board moves once, when it lands.
  expect(l.fx.find(f => f.kind === 'coins')?.value).toBe(l.earn.coins)
})

// ---- the build party ----

test('coins that raise a build set off confetti over it, and every crab walks over to cheer', async () => {
  // 1 coin for the call, 10 for the harvest: from 0 lifetime coins that is the scarecrow (10).
  const l = finish('Raise the scarecrow', ctxOf(0))
  const confetti = l.fx.find(f => f.kind === 'confetti')
  expect(confetti?.unlock).toBe('scarecrow')
  const coins = l.fx.find(f => f.kind === 'coins')
  expect((confetti?.t0 ?? 0) - (coins?.t0 ?? 0)).toBeGreaterThanOrEqual(0)
  for (const c of l.crabs.filter(c => c.leavingAt === undefined)) {
    const m = c.jobs.find(j => j.kind === 'muster')
    expect(Math.abs((m?.to.x ?? 0) - STANDS.scarecrow.x)).toBeLessThanOrEqual(7)
    expect(Math.abs((m?.to.y ?? 0) - STANDS.scarecrow.y)).toBeLessThanOrEqual(4)
  }
  const spots = l.crabs.filter(c => c.leavingAt === undefined).map(c => JSON.stringify(c.jobs.find(j => j.kind === 'muster')?.to))
  expect(new Set(spots).size).toBe(spots.length)
})

test('no party when the coins raise nothing, or when the bank is not known', async () => {
  expect(finish('Nothing new', ctxOf(15)).fx.some(f => f.kind === 'confetti')).toBe(false)
  expect(finish('No bank', ctxOf()).fx.some(f => f.kind === 'confetti')).toBe(false)
  expect(finish('Nothing new', ctxOf(15)).crabs.some(c => c.jobs.some(j => j.kind === 'muster'))).toBe(false)
})

// ---- the crab diary ----

test('every main-loop call is counted by errand, and the diary names the top three', async () => {
  const l = finish('Count me', ctxOf())
  expect(l.earn.trips[errandKey('inspect')]).toBe(1)
  expect(l.earn.trips[errandKey('stake')]).toBe(2)
  let e = emptyEarn(T0)
  for (let k = 0; k < 5; k++) e = countErrand(e, 'till')
  e = countErrand(countErrand(e, 'water'), 'water')
  e = countErrand(e, 'inspect')
  e = countErrand(e, 'harvest')
  expect(diaryLine(e.trips)).toBe('Crab diary: 5 rows hoed · 2 buckets of water · 1 row read')
  expect(diaryLine({})).toBeUndefined()
})

// ---- idle crabs ----

const crab = (stepId: string, plot: number): Crab => ({ stepId, plot, anchor: { ft: 0, pt: home(plot) }, jobs: [], restSince: 0 })
const CRABS = [crab('a', 0), crab('b', 1), crab('c', 2), crab('d', 3)]
const ctxFor = (crabs: Crab[], ft: number, owned = 6): IdleCtx => ({
  owned, travellers: travellersOf(crabs, ft), sky: 'day', weather: null, idleCrabs: crabs.map(c => c.stepId),
  plots: Object.fromEntries(crabs.map(c => [c.stepId, c.plot])),
})
const same = (a: Pt, b: Pt): boolean => a.x === b.x && a.y === b.y

test('every idle routine is one unbroken walk from home and back home, filling its slot exactly', async () => {
  const seen = new Set<Routine>()
  for (let seed = 1; seed <= 40; seed++) {
    for (let k = 0; k < 6; k++) {
      // Midday local, so lunch, naps and the sunset rows all get their turns across the seeds.
      const ft = T0 + k * SLOT_MS + 7 * 3_600_000
      const ctx = ctxFor(CRABS, ft)
      for (const c of CRABS) {
        seen.add(idleRoutine(c, seed, ft, ft, ctx))
        const a = idleActor(c, c.plot, seed, ft, ft, ctx)
        const s0 = Math.floor(ft / SLOT_MS) * SLOT_MS
        expect(a.legs[0]?.t0).toBe(s0)
        expect(same(a.legs[0]?.from ?? { x: -1, y: -1 }, home(c.plot))).toBe(true)
        a.legs.forEach((g, i) => {
          const prev = a.legs[i - 1]
          if (!prev) return
          expect(g.t0).toBe(prev.t0 + prev.beats * BEAT)
          expect(same(g.from, prev.to)).toBe(true)
        })
        const last = a.legs[a.legs.length - 1]
        expect(same(last?.to ?? { x: -1, y: -1 }, home(c.plot))).toBe(true)
        expect((last?.t0 ?? 0) + (last?.beats ?? 0) * BEAT).toBe(s0 + SLOT_MS)
      }
    }
  }
  for (const r of ['chat', 'tag', 'visit', 'greet', 'stretch', 'wander'] as Routine[]) expect(seen.has(r)).toBe(true)
})

test('a crab someone visits stays home to greet them, and the two who play tag cheer together', async () => {
  let visits = 0, tags = 0
  for (let seed = 1; seed <= 200; seed++) {
    const ft = T0 + (seed % 7) * SLOT_MS
    const ctx = ctxFor(CRABS, ft)
    const kinds = new Map(CRABS.map(c => [c.stepId, idleRoutine(c, seed, ft, ft, ctx)]))
    const visitors = CRABS.filter(c => kinds.get(c.stepId) === 'visit')
    if (visitors.length) {
      visits++
      expect([...kinds.values()].includes('greet')).toBe(true)
    }
    const players = CRABS.filter(c => kinds.get(c.stepId) === 'tag')
    if (players.length) {
      tags++
      expect(players.length).toBe(2)
      const cheers = players.map(c => idleActor(c, c.plot, seed, ft, ft, ctx).legs.filter(g => g.pose === 'cheer').map(g => g.t0))
      expect(cheers[0]?.[0]).toBe(cheers[1]?.[0])
    }
  }
  expect(visits).toBeGreaterThan(5)
  expect(tags).toBeGreaterThan(3)
})

test('a pending step\'s crab never roams, and the travellers take turns slot by slot', async () => {
  const many = [...CRABS, crab('e', 4), crab('f', 5)]
  const picks = new Set<string>()
  for (let k = 0; k < 6; k++) for (const id of travellersOf(many, T0 + k * SLOT_MS)) picks.add(id)
  expect(picks.size).toBe(many.length)
  const ft = T0 + 3 * SLOT_MS
  for (let seed = 1; seed <= 30; seed++) {
    expect(idleRoutine(crab('p', 2), seed, ft, ft, { ...ctxFor(CRABS, ft), isPending: true, travellers: [] })).toBe('sharpen')
  }
})
