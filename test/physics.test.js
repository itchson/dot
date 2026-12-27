import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { shell, facePoint } from '../src/shape.js'
import { SoftBody, STEP, volume } from '../src/soft-body.js'
import { makeDot } from '../src/dot.js'
import { Flight } from '../src/flight.js'
import { Motion } from '../src/motion.js'
import { interactions } from '../src/input.js'

function close(a, b, tolerance = 1e-5) {
  assert.ok(Math.abs(a - b) < tolerance, a + ' differs from ' + b)
}
function maxError(a, b) {
  return a.reduce((out, x, i) => Math.max(out, Math.abs(x - b[i])), 0)
}
function advance(b, n) {
  for (let i = 0; i < n; i++) b.advance(STEP)
}
function scene() {
  const motion = new Motion(),
    f = new Flight(),
    dot = makeDot({ detail: 16, fibers: 100 })
  // Isolate mechanical recovery from unrelated autonomous gestures.
  motion.mode = 0
  f.layout([[0, 0, 1440, 900]], 180)
  const input = interactions(dot, f, motion, () => {})
  function step(n = 1) {
    for (let i = 0; i < n; i++) {
      dot.update(1 / 60, motion.pose(1 / 60, dot.body.handles.length > 0, f), f)
      f.advance(1 / 60, dot.measure())
    }
  }
  step(3)
  return { dot, motion, f, input, step }
}

test('simulation and display shells are closed and consistently wound', () => {
  for (const freq of [7, 24, 32, 36, 48]) {
    const shape = shell(freq),
      v = shape.attributes.rest,
      faces = shape.index.array
    assert.equal(v.count, 10 * freq ** 2 + 2)
    const pairs = new Map()
    for (let i = 0; i < faces.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = faces[i + j],
          b = faces[i + ((j + 1) % 3)]
        assert.notEqual(a, b)
        const key = Math.min(a, b) * v.count + Math.max(a, b)
        pairs.set(key, (pairs.get(key) || 0) + (a > b ? 1 : -1))
      }
    }
    assert.equal(pairs.size, faces.length / 2)
    for (const sum of pairs.values()) assert.equal(sum, 0)
    close(volume(v.array, faces, new Float32Array(v.array.length)), 2.182, 0.035)
  }
})

test('orientation and normals agree with area sums on the deformed mesh', () => {
  const { dot, step } = scene()
  dot.body.grab(facePoint(0.51, 0.37)).target.x += 0.61
  step(12)
  const g = dot.surface.geometry
  const actual = g.attributes.normal.array.slice()
  g.computeVertexNormals()
  assert.ok(maxError(g.attributes.normal.array, actual) < 0.0001)
})

test('one grab keeps volume, rebounds beyond rest and settles', () => {
  const b = new SoftBody(),
    h = b.grab(new Vector3(0.98, -0.12, 0.06))
  h.target.x += 0.87
  advance(b, 100)
  h.read(h.sample)
  close(h.sample[0], h.target.x, 0.014)
  close(volume(b.p, b.faces, b.gradient) / b.capacity, 1, 0.023)
  b.release()
  let min = Infinity
  for (let i = 0; i < 45; i++) {
    advance(b, 1)
    h.read(h.sample)
    min = Math.min(min, h.sample[0])
  }
  assert.ok(min < h.anchor.x - 0.095)
  advance(b, 210)
  assert.ok(maxError(b.p, b.rest) < 0.001)
})

test('substeps agree at 30, 60 and 120 Hz and a long stall is bounded', () => {
  const states = [30, 60, 120].map((hz) => {
    const b = new SoftBody()
    b.impulse(facePoint(0.41, 0.12), new Vector3(1, -3, -2))
    for (let i = 0; i < hz / 2; i++) b.advance(1 / hz)
    return b
  })
  for (const b of states) assert.deepEqual(b.p, states[0].p)
  states[0].advance(30)
  states[1].advance(0.1)
  assert.deepEqual(states[0].p, states[1].p)
})

test('right drag launches without Shift and remains pinned with Shift', () => {
  const { dot, input, step, motion, f } = scene()
  const e = { x: 860, y: 450, button: 2, t: 10 }
  assert.ok(input.down(e))
  input.move({ ...e, x: 955 })
  step(12)
  assert.ok(dot.measure()[2] > 1.18)
  input.up({ ...e, x: 955 })
  assert.equal(dot.body.handles.length, 0)
  assert.ok(f.vx > 500 && Math.abs(f.vy) < 0.01)
  f.center()
  step(100)
  for (const x of [860, 580]) {
    assert.ok(input.down({ ...e, x }))
    input.hold(true)
    input.up({ ...e, x: x + (x - 720) * 0.74, shiftKey: true })
    step(20)
  }
  assert.equal(dot.body.handles.length, 2)
  const world = new Vector3()
  for (const mood of [2, 1, 3, 0]) {
    motion.select(mood)
    for (let frame = 0; frame < 35; frame++) {
      step()
      for (const h of dot.body.handles) {
        h.read(h.sample)
        dot.group.localToWorld(world.fromArray(h.sample))
        assert.ok(world.distanceTo(h.world) < 0.024)
      }
    }
  }
  input.hold(false)
  assert.equal(dot.body.handles.length, 0)
  assert.equal(f.vx, 0)
  assert.equal(f.vy, 0)
  step(120)
  assert.ok(maxError(dot.body.p, dot.body.rest) < 0.025)
})

test('a held pull launches in its final direction, even after reversing and waiting', () => {
  const { input, step, f } = scene()
  const right = { x: 720, y: 450, t: 0, button: 2 }
  input.down(right)
  input.move({ ...right, x: 630, y: 502, t: 100 })
  step(5)
  input.move({ ...right, x: 860, y: 380, t: 200 })
  step(150)
  input.up({ ...right, x: 860, y: 380, t: 2700 })
  assert.ok(f.vx > 900 && f.vy < 0)
  close(f.vx / f.vy, -2)
  step(10)
  assert.ok(f.x > 820 && f.y < 390)
})

test('a cancelled, un-stretched or Shift-assisted pull does not launch', () => {
  for (const action of ['cancel', 'return', 'shift']) {
    const { input, step, f } = scene()
    const down = { x: f.x, y: f.y, t: 0, button: 2 }
    const far = { ...down, x: f.x + 120 }
    input.down(down)
    input.move(far)
    step(5)
    if (action === 'shift') {
      input.hold(true)
      input.hold(false)
    }
    input.up({ ...(action === 'return' ? down : far), cancel: action === 'cancel', t: 300 })
    assert.equal(f.vx, 0)
    assert.equal(f.vy, 0)
  }
})

test('extreme eye and lobe pulls never separate the rig or leave pins on blur', () => {
  const { dot, input, step } = scene()
  for (const [id, side] of [
    [3, -1],
    [7, 1],
  ]) {
    const pos = dot.group.children[side === 1 ? 2 : 1].getWorldPosition(new Vector3())
    const down = { id, button: 2, t: 1, x: 720 + pos.x * 180, y: 450 - pos.y * 180 }
    assert.ok(input.down(down))
    input.move({ ...down, x: 720 - side * 6000, y: 450 + side * 800 })
  }
  step(40)
  const a = dot.group.children[1],
    b = dot.group.children[2]
  assert.ok(a.position.x < b.position.x)
  close(a.quaternion.length(), 1)
  close(b.quaternion.length(), 1)
  input.reset()
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    input.nudge(x, y, 999)
  step(100)
  assert.ok(dot.body.p.every(Number.isFinite))
  input.reset()
  step(180)
  assert.equal(dot.body.handles.length, 0)
  assert.ok(maxError(dot.body.p, dot.body.rest) < 0.025)
})

test('interrupted moods preserve both position and velocity, including mid-hop', () => {
  const m = new Motion()
  m.pose(0, false)
  m.select(2)
  for (let i = 0; i < 27; i++) m.pose(1 / 60, false)
  const a = structuredClone(m.pose(0, false))
  m.select(3)
  const b = m.pose(0, false)
  for (const k of Object.keys(a.velocity)) {
    close(a[k], b[k])
    close(a.velocity[k], b.velocity[k])
  }
  for (let i = 0; i < 200; i++) {
    if (i % 6 === 0) m.select(i % 5 === 0 ? 2 : i % 4)
    const pose = m.pose(1 / 60, true)
    assert.ok(pose.stretch > 0.74 && pose.stretch < 1.33)
    assert.ok(pose.left >= -0.001 && pose.left < 1.4)
    close(
      m.weights.reduce((a, c) => a + c, 0),
      1
    )
  }
})

test('a partial eye grab follows the chosen end through blinks, then returns to rest', () => {
  const { dot, input, step, f, motion } = scene()
  motion.reduced = true
  step(20)
  for (const side of [-1, 1])
    for (const pole of [-1, 1]) {
      const eye = dot.group.children[side < 0 ? 1 : 2],
        g = eye.geometry.attributes
      const v = eye.localToWorld(new Vector3(0, pole * 0.8, 0.6))
      const down = { button: 2, x: f.x + f.radius * v.x, y: f.y - f.radius * v.y, t: 1, shiftKey: true }
      assert.ok(input.down(down))
      const h = dot.body.handles[0]
      assert.equal(h.side, side)
      close(h.lens.y, pole * 0.8, 0.03)
      input.up({ ...down, x: down.x + side * 93, t: 70 })
      step(22)
      const last = g.position.count - 1
      assert.ok(side * pole * (g.position.getX(0) - g.position.getX(last)) > 0.4)
      const cheek = dot.body.bind(eye.userData.socket.toArray())
      const sampled = new Float32Array(3)
      for (const mood of [3, 1, 0]) {
        motion.select(mood)
        for (let i = 0; i < 20; i++) {
          step()
          cheek(sampled)
          close(eye.position.distanceTo(new Vector3().fromArray(sampled)), 0.005, 0.0005)
          assert.ok(g.position.array.every(Number.isFinite))
          assert.ok(g.normal.array.every(Number.isFinite))
        }
      }
      input.hold(false)
      step(100)
      assert.ok(maxError(g.position.array, g.rest.array) < 0.001)
      assert.equal(f.vx, 0)
    }
})

test('turns traverse the back, pause for grabs and recover on all axes', () => {
  const m = new Motion()
  m.select(0) // Isolate the four commanded spins from Auto's random rolls.
  for (const [x, y] of [
    [0, 0],
    [0, 0],
    [0, 0],
    [3300, 920],
  ]) {
    m.spin(x, y)
    let half = false
    for (let i = 0; i < 140; i++) {
      const pose = m.pose(1 / 60, false)
      close(pose.rotation.length(), 1)
      if (Math.abs(pose.rotation.w) < 0.17) half = true
      if (i === 23) {
        const q = pose.rotation.clone()
        for (let j = 0; j < 30; j++) m.pose(1 / 60, true)
        close(m.rotation.angleTo(q), 0)
      }
    }
    assert.ok(half)
    assert.ok(!m.turning)
    close(m.rotation.w, 1)
  }
})

test('the wake trails travel in screen space after rotation', () => {
  const { dot, motion, f } = scene()
  const pose = motion.pose(0, false)
  f.flowX = 0.84
  f.flowY = 0.54
  for (const yaw of [0, 0.72, -1.56, 2.7, Math.PI]) {
    pose.yaw = yaw
    dot.update(0, pose, f)
    const { stream, rest } = dot.body
    const dir = new Vector3(f.flowX, f.flowY, 0).normalize()
    const p = new Vector3()
    let min = Infinity,
      max = -Infinity,
      tail,
      nose
    for (let i = 0; i < stream.length; i += 3) {
      const projection = p.fromArray(rest, i).applyQuaternion(dot.group.quaternion).dot(dir)
      const delta = p.fromArray(stream, i).applyQuaternion(dot.group.quaternion).dot(dir)
      if (projection < min) {
        min = projection
        tail = delta
      }
      if (projection > max) {
        max = projection
        nose = delta
      }
    }
    assert.ok(tail < -0.1 && nose > tail + 0.13)
  }
})
