import assert from 'node:assert/strict'
import test from 'node:test'
import { Companion } from '../src/companion.js'
import { Motion } from '../src/motion.js'

function generator(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function run(c, seconds, { held = false, flight = null, auto = true, hz = 60 } = {}) {
  const changes = []
  for (let j = 0; j < Math.round(seconds * hz); j++) {
    c.step(1 / hz, held, flight, auto)
    if (c.changed) changes.push(c.state)
  }
  return changes
}

test('idle decisions lead to a yawn and sleep across refresh rates', () => {
  for (const hz of [30, 60, 144]) {
    const c = new Companion(generator(14))
    const changes = run(c, 105, { hz })
    assert.ok(changes.includes('listen'))
    assert.deepEqual(changes.slice(-2), ['yawn', 'sleep'])
    assert.ok(changes.length < 30)
    assert.equal(c.state, 'sleep')
    c.tap()
    assert.deepEqual(run(c, 1, { hz }), ['wake'])
    assert.ok(c.quiet < 1.1)
  }
})

test('pins and carrying take priority, even across a full sleep interval', () => {
  const c = new Companion(generator(35))
  run(c, 110)
  c.engage()
  run(c, 120, { held: true })
  assert.equal(c.state, 'held')
  assert.equal(c.quiet, 0)
  c.release(0.69)
  run(c, 0.3)
  assert.notEqual(c.state, 'sleep')
  run(c, 105, { flight: { grip: {}, radius: 1, vx: 0, vy: 0 } })
  assert.equal(c.state, 'carried')
  assert.ok(c.quiet === 0)
  run(c, 2)
  assert.notEqual(c.state, 'sleep')
})

test('awake, curious, startled, upset and reassured are interruptible', () => {
  const c = new Companion(generator(282))
  c.sense(0.64, 0.24, 0.53)
  run(c, 0.3)
  assert.equal(c.state, 'watch')
  c.sense(-0.58, 0.23, 10)
  run(c, 0.1)
  assert.equal(c.state, 'startle')
  run(c, 1)
  for (let i = 0; i < 3; i++) {
    c.impact(1, 0, 0.94)
    run(c, 0.3)
  }
  assert.equal(c.state, 'sulk')
  const stress = c.stress
  c.tap()
  run(c, 0.3)
  assert.equal(c.state, 'delight')
  assert.ok(c.stress < stress * 0.5)
  c.step(0.1, true, null, true)
  assert.equal(c.state, 'held')
})

test('wall vocals are sparse, varied and never repeat the previous two families', () => {
  const c = new Companion(generator(110))
  const seen = new Set(),
    recent = []
  let voiced = 0
  for (let i = 0; i < 200; i++) {
    const force = [0.2, 0.47, 0.8, 1][i % 4]
    const mode = i % 5
    c.impact(1, 0, force)
    let name = c.wallVoice(force, mode)
    if (name) {
      assert.equal(c.wallVoice(1, mode), undefined)
      if (name === 'uff') name = 'oof'
      assert.ok(!recent.includes(name))
      recent.unshift(name)
      recent.splice(2)
      seen.add(name)
      voiced++
    }
    run(c, 0.78)
  }
  assert.ok(seen.size >= 7)
  assert.ok(voiced > 50 && voiced < 185)
  assert.equal(c.wallVoice(0.01, 4), undefined)
})

test('a manual mood stays selected until Auto resumes', () => {
  const m = new Motion()
  m.select(1)
  for (let i = 0; i < 1000; i++) m.pose(0.1, false)
  assert.equal(m.mode, 1)
  assert.equal(m.mind.state, 'manual')
  m.select(4)
  for (let i = 0; i < 1000; i++) m.pose(0.1, false)
  assert.equal(m.mind.state, 'sleep')
  assert.ok(m.out.left < 0.001 && m.out.right < 0.001)
  const prev = m.out.y
  m.tap()
  const out = m.pose(0, false)
  assert.equal(prev, out.y)
  for (let i = 0; i < 60; i++) m.pose(1 / 60, false)
  assert.ok(m.out.left > 0.91 && m.out.right > 0.91)
})
