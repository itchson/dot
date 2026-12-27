import test from 'node:test'
import assert from 'node:assert/strict'
import { Flight } from '../src/flight.js'

const areas = [
  [-1440, 0, 0, 2512],
  [0, 0, 3072, 1680],
]
function setup() {
  const f = new Flight()
  f.layout(areas, 138, 1)
  return f
}
function throwAt(vx, vy, hz = 120) {
  const f = setup(),
    { x, y } = f
  f.grab(x, y, 0)
  for (let i = 1; i <= hz / 5; i++) f.move(x + (i * vx) / hz, y + (i * vy) / hz, (1000 * i) / hz)
  f.drop(x + vx * 0.2, y + vy * 0.2, 200)
  return f
}

test('release speed is independent of input sampling rate', () => {
  for (const hz of [30, 60, 120, 1000]) {
    const f = throwAt(1200, -660, hz)
    assert.ok(Math.abs(f.vx - 1200) < 0.001 && Math.abs(f.vy + 660) < 0.001)
    const x = f.x
    f.advance(1 / 60)
    assert.ok(f.x > x)
  }
})
test('a stationary release stops, a flick after a pause still throws', () => {
  const f = setup()
  f.grab(1540, 870, 0)
  f.move(1930, 1020, 85)
  f.drop(1930, 1020, 600)
  assert.equal(f.vx, 0)
  assert.equal(f.vy, 0)
  assert.equal(f.x, 1926)
  assert.equal(f.y, 990)
  f.grab(f.x, f.y, 800)
  f.move(1930, 990, 2400)
  f.move(1990, 990, 2420)
  f.drop(2040, 990, 2440)
  assert.ok(f.vx > 1500)
})
test('wall impact squashes along the normal, stronger throws squash more', () => {
  const impacts = []
  for (const speed of [490, 2800]) {
    const f = setup()
    f.vx = speed
    f.x = 2929
    f.hit = (nx, ny, k) => impacts.push({ nx, ny, k })
    f.advance(0.02)
    assert.ok(f.vx < 0 && Math.abs(f.vx) < speed)
    f.advance(0.066)
    assert.ok(f.xx < 1 && f.yy > 1)
    assert.ok(Math.abs(f.xx * f.yy - f.xy * f.xy - 1) < 0.00001)
    impacts.at(-1).squash = f.xx
  }
  assert.equal(impacts.length, 2)
  assert.ok(impacts[1].k > impacts[0].k)
  assert.ok(impacts[1].squash < impacts[0].squash)
})
test('drag across a monitor seam, fling, hit both axes, then unplug', () => {
  const f = setup()
  f.grab(f.x, f.y, 0)
  f.move(-640, 1030, 240)
  f.move(-810, 1200, 285)
  f.drop(-900, 1290, 310)
  assert.equal(f.area, 0)
  const hits = []
  f.hit = (x, y) => hits.push([x, y])
  for (let i = 0; i < 420; i++) {
    f.advance(1 / 60, [1.25, 1, 1.4, 1.13])
    assert.ok(f.x >= -1440 + 138 * 1.25 && f.x <= -138 * 1.4)
    assert.ok(f.y >= 138 && f.y <= 2512 - 138 * 1.13)
  }
  assert.ok(hits.some(([x]) => x !== 0) && hits.some(([, y]) => y !== 0))
  assert.equal(f.vx, 0)
  assert.equal(f.vy, 0)
  f.layout([areas[1]], 138)
  f.advance(1 / 60)
  assert.ok(f.x >= 138 && f.y >= 138 && f.y <= 1542)
})
test('corner collision reverses both axes and stays stable after long stalls', () => {
  const f = setup()
  f.x = 139
  f.y = 140
  f.vx = -4600
  f.vy = -3800
  f.advance(0.1)
  assert.ok(f.vx > 0 && f.vy > 0)
  f.advance(30)
  assert.ok(f.x > 0 && f.x < 3072 && f.y > 0 && f.y < 1680)
})

test('elastic throw strength grows with pull length and saturates safely', () => {
  const f = setup()
  let last = -1
  for (const d of [0.01, 0.18, 0.28, 0.48, 0.82, 1.03, 1.18]) {
    f.launch(0, -d, d)
    assert.equal(f.vx, 0)
    assert.ok(-f.vy > last)
    last = -f.vy
  }
  f.launch(0.52, 0.52, 999)
  assert.ok(f.vx > 0 && f.vx === f.vy && Math.hypot(f.vx, f.vy) <= 6000)
})

test('same native timestamp preserves fast flick and caps energy', () => {
  const f = setup()
  f.grab(f.x, f.y, 20)
  f.move(f.x + 160, f.y - 40, 20)
  f.drop(f.x, f.y, 20)
  assert.ok(f.vx > 2000 && Math.hypot(f.vx, f.vy) <= f.radius * 39 + 0.001)
  assert.ok(Math.abs(f.vx / f.vy + 4) < 0.001)
})

test('a stretched body spanning two walls keeps sliding without duplicate impacts', () => {
  const f = new Flight()
  f.layout([[0, 0, 300, 540]], 110)
  f.vx = 2000
  f.vy = -460
  f.hit = () => assert.fail('unexpected wall impact')
  f.advance(1 / 30, [1.65, 1, 1.65, 1])
  assert.equal(f.vx, 0)
  assert.equal(f.x, 150)
  assert.ok(f.vy < 0 && f.y < 270)
})

test('angled travel elongates only the motion axis and moves the wake', () => {
  for (const [x, y] of [
    [1, 0],
    [0, 1],
    [-0.8, 0.6],
    [0.6, -0.8],
  ]) {
    const f = setup()
    f.launch(x, y, 1)
    f.advance(1 / 12)
    const a = f.xx * x - f.xy * y,
      b = f.xy * x - f.yy * y
    assert.ok(a * x - b * y > 1.04)
    assert.ok(Math.abs(a * y + b * x) < 1e-6)
    assert.ok(f.flowX * x - f.flowY * y > 0.5)
    assert.ok(Math.abs(f.xx * f.yy - f.xy * f.xy - 1) < 0.00001)
  }
})
