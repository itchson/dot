import test from 'node:test'
import assert from 'node:assert/strict'
import { SoftBody, STEP } from '../src/soft-body.js'
import { shell, facePoint } from '../src/shape.js'
import { pull } from '../src/input.js'

// This checks what is drawn. A closed simulation cage alone doesn't guarantee
// that interpolation onto the denser, scalloped display surface stayed smooth.
function inspect(g) {
  const faces = g.index.array,
    n = new Float32Array(faces.length)
  const count = g.attributes.position.count
  const areas = new Float32Array(faces.length / 3)
  const edge = new Map(),
    pairs = []
  for (let i = 0; i < faces.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = faces[i + j],
        b = faces[i + ((j + 1) % 3)],
        key = Math.min(a, b) * count + Math.max(a, b)
      if (edge.has(key)) pairs.push(i, edge.get(key))
      else edge.set(key, i)
    }
  return (p) => {
    let min = 1,
      cos = 1
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] * 3,
        b = faces[i + 1] * 3,
        c = faces[i + 2] * 3
      const x = p[b] - p[a],
        y = p[b + 1] - p[a + 1],
        z = p[b + 2] - p[a + 2]
      const u = p[c] - p[a],
        v = p[c + 1] - p[a + 1],
        w = p[c + 2] - p[a + 2]
      const nx = y * w - z * v,
        ny = z * u - x * w,
        nz = x * v - y * u
      const area = Math.sqrt(nx * nx + ny * ny + nz * nz)
      areas[i / 3] ||= area
      min = Math.min(min, area / areas[i / 3])
      n[i] = nx / area
      n[i + 1] = ny / area
      n[i + 2] = nz / area
    }
    for (let i = 0; i < pairs.length; i += 2) {
      const a = pairs[i],
        b = pairs[i + 1]
      cos = Math.min(cos, n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2])
    }
    assert.ok(min > 0.15, 'Minimum area fraction ' + min)
    assert.ok(cos > 0.72, 'Maximum dihedral ' + (Math.acos(cos) * 180) / Math.PI)
  }
}

test('six opposing pulls and abrupt reversals keep the rendered skin rounded', () => {
  const b = new SoftBody(),
    g = shell(36),
    check = inspect(g)
  const skin = b.bind(g.attributes.rest.array),
    out = g.attributes.position.array
  check(g.attributes.rest.array)
  for (let i = 0; i < 6; i++) {
    const theta = (i * Math.PI) / 3 - 0.19
    const a = facePoint(0.8 * Math.cos(theta), 0.8 * Math.sin(theta))
    const h = b.grab(a)
    h.world = h.target
    h.base = a.clone()
    h.axis = a.clone().setZ(0).normalize()
    pull(h, 8 * a.x, 8 * a.y, b.handles)
  }
  for (let i = 0; i < 128; i++) {
    if (i === 35 || i === 48)
      for (const h of b.handles) {
        const { x, y } = h.anchor
        pull(h, i === 35 ? -y * 4 : x * 4, i === 35 ? x * 4 : y * 4, b.handles)
      }
    if (i === 74) b.release()
    b.advance(STEP)
    skin(out)
    check(out)
  }
})
