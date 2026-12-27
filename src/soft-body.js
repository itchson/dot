import { Vector3 } from 'three'
import { shell } from './shape.js'

export const STEP = 1 / 120
const H2 = STEP * STEP
const damping = Math.exp(-7.8 * STEP)
const strainCompliance = 0.00064 / H2

// Compact C3 radial kernel. Interpolate displacements, not positions, so the
// display mesh keeps its curvature regardless of simulation resolution.
function weights(rest, x, y, z, radius, indices, values) {
  const start = values.length
  let sum = 0
  for (let j = 0; j < rest.length; j += 3) {
    const a = rest[j] - x,
      b = rest[j + 1] - y,
      c = rest[j + 2] - z
    const d2 = a * a + b * b + c * c
    if (d2 >= radius * radius) continue
    const t = 1 - d2 / (radius * radius)
    const w = t * t * t * t
    indices.push(j)
    values.push(w)
    sum += w
  }
  for (let j = start; j < values.length; j++) values[j] /= sum
}

function edges(rest, triangles) {
  const result = []
  for (let t = 0; t < triangles.length; t += 3) {
    for (let n = 0; n < 3; n++) {
      const a = triangles[t + n] * 3,
        b = triangles[t + ((n + 1) % 3)] * 3
      if (a < b)
        result.push(a, b, Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]))
    }
  }
  return new Float32Array(result)
}

// Signed volume by tetrahedra to the origin. On a closed surface the sum of
// adjacent area normals gives the exact derivative at each shared vertex.
export function volume(p, triangles, gradient) {
  let v = 0
  gradient.fill(0)
  for (let i = 0; i < triangles.length; i += 3) {
    const a = 3 * triangles[i],
      b = 3 * triangles[i + 1],
      c = 3 * triangles[i + 2]
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2]
    const vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2]
    const x = (uy * vz - uz * vy) / 6,
      y = (uz * vx - ux * vz) / 6,
      z = (ux * vy - uy * vx) / 6
    v += x * p[a] + y * p[a + 1] + z * p[a + 2]
    gradient[a] += x
    gradient[b] += x
    gradient[c] += x
    gradient[a + 1] += y
    gradient[b + 1] += y
    gradient[c + 1] += y
    gradient[a + 2] += z
    gradient[b + 2] += z
    gradient[c + 2] += z
  }
  return v
}

// Shape gradients of a triangle in its rest tangent frame. Its local map
// carries two orthogonal axes, even on a highly curved part of the shell.
function frames(rest, faces) {
  const frames = new Float32Array(faces.length * 3)
  const a = new Vector3(),
    u = new Vector3(),
    v = new Vector3()
  for (let i = 0, j = 0; i < faces.length; i += 3, j += 9) {
    a.fromArray(rest, 3 * faces[i])
    u.fromArray(rest, 3 * faces[i + 1]).sub(a)
    v.fromArray(rest, 3 * faces[i + 2]).sub(a)
    const len = u.length()
    u.divideScalar(len)
    const skew = u.dot(v)
    v.addScaledVector(u, -skew)
    const inv = 1 / v.length()
    u.toArray(frames, j)
    v.multiplyScalar(inv).toArray(frames, j + 3)
    frames[j + 6] = 1 / len
    frames[j + 7] = (-skew * inv) / len
    frames[j + 8] = inv
  }
  return frames
}

function strainLimit(p, faces, frame) {
  let changed = false
  for (let i = 0, j = 0; i < faces.length; i += 3, j += 9) {
    const a = faces[i] * 3,
      b = faces[i + 1] * 3,
      c = faces[i + 2] * 3
    const ux = frame[j],
      uy = frame[j + 1],
      uz = frame[j + 2]
    const vx = frame[j + 3],
      vy = frame[j + 4],
      vz = frame[j + 5]
    const l = frame[j + 6],
      m = frame[j + 7],
      n = frame[j + 8]
    const x = p[b] - p[a],
      y = p[b + 1] - p[a + 1],
      z = p[b + 2] - p[a + 2]
    const r = (p[c] - p[a]) * n + x * m,
      s = (p[c + 1] - p[a + 1]) * n + y * m,
      t = (p[c + 2] - p[a + 2]) * n + z * m
    const xx = (x * ux + y * uy + z * uz) * l,
      yy = r * vx + s * vy + t * vz
    const xy = 0.5 * ((x * vx + y * vy + z * vz) * l + r * ux + s * uy + t * uz)
    const lower = 0.6,
      upper = 2.38
    const mid = 0.5 * (xx + yy),
      d = 0.5 * (xx - yy)
    const spread = Math.sqrt(d * d + xy * xy)
    if (mid - spread >= lower && mid + spread <= upper) continue
    // Project the most compressed or most stretched material direction.
    changed = true
    const low = mid - spread < lower
    const lambda = low ? mid - spread : mid + spread
    const correction = (low ? lower : upper) - lambda
    let u = xy,
      v = lambda - xx
    if (Math.abs(lambda - yy) > Math.abs(v)) {
      u = lambda - yy
      v = xy
    }
    if (u === 0 && v === 0) u = 1
    const f = u * l + v * m,
      g = v * n,
      h = -(f + g)
    const gain = correction / (f * f + g * g + h * h)
    const dx = (ux * u + vx * v) * gain,
      dy = (uy * u + vy * v) * gain,
      dz = (uz * u + vz * v) * gain
    p[a] += h * dx
    p[a + 1] += h * dy
    p[a + 2] += h * dz
    p[b] += f * dx
    p[b + 1] += f * dy
    p[b + 2] += f * dz
    p[c] += g * dx
    p[c + 1] += g * dy
    p[c + 2] += g * dz
  }
  return changed
}

export class SoftBody {
  constructor(frequency = 7) {
    const cage = shell(frequency)
    this.rest = cage.attributes.rest.array
    this.p = cage.attributes.position.array
    this.faces = cage.index.array
    this.frames = frames(this.rest, this.faces)
    this.links = edges(this.rest, this.faces)
    this.velocity = new Float32Array(this.p.length)
    this.stream = new Float32Array(this.p.length)
    this.previous = this.p.slice()
    this.gradient = new Float32Array(this.p.length)
    this.capacity = volume(this.rest, this.faces, this.gradient)
    this.handles = []
    this.time = 0
  }

  // Bind once. The same map is used for skin vertices, eyes and pick points.
  bind(points) {
    const { rest, p } = this
    const index = [],
      weight = [],
      first = [0]
    for (let i = 0; i < points.length; i += 3) {
      weights(rest, points[i], points[i + 1], points[i + 2], 0.519, index, weight)
      first.push(index.length)
    }
    const offsets = new Uint32Array(first),
      ids = new Uint16Array(index),
      w = new Float32Array(weight)
    const delta = new Float32Array(rest.length)
    return (out) => {
      for (let i = 0; i < p.length; i++) delta[i] = p[i] - rest[i]
      for (let i = 0, k = 0; i < points.length; i += 3, k++) {
        let x = points[i],
          y = points[i + 1],
          z = points[i + 2]
        for (let j = offsets[k]; j < offsets[k + 1]; j++) {
          const q = ids[j],
            f = w[j]
          x += delta[q] * f
          y += delta[q + 1] * f
          z += delta[q + 2] * f
        }
        out[i] = x
        out[i + 1] = y
        out[i + 2] = z
      }
    }
  }

  grab(anchor) {
    const sample = new Float32Array(3),
      read = this.bind(anchor.toArray())
    read(sample)
    const target = new Vector3().fromArray(sample)
    // Spread each grab over a whole patch of material, not a single vertex.
    const field = new Float32Array(this.p.length / 3)
    const v = new Vector3()
    for (let j = 0; j < field.length; j++) {
      const d2 = v.fromArray(this.rest, j * 3).distanceToSquared(anchor)
      const q = d2 / (0.18 + 0.035 * anchor.z * anchor.z)
      field[j] = (1 + 0.8 * q) * Math.exp(-q)
    }
    const handle = { anchor, target, field, sample, read }
    this.handles.push(handle)
    return handle
  }

  release(handle) {
    this.handles = handle ? this.handles.filter((h) => h !== handle) : []
  }

  impulse(point, direction, width = 0.36) {
    const v = new Vector3()
    for (let i = 0; i < this.p.length; i += 3) {
      const r2 = v.fromArray(this.rest, i).distanceToSquared(point)
      const f = Math.exp(-r2 / (2 * width * width))
      this.velocity[i] += f * direction.x
      this.velocity[i + 1] += f * direction.y
      this.velocity[i + 2] += f * direction.z
    }
  }

  // The moving rest shape has a round, compressed nose and a longer, narrower
  // wake. Advect the displacement with the rig but leave velocity in the solver.
  flow(axis) {
    const power = axis.length()
    if (power < 0.0001 && !this.flying) return
    this.flying = power >= 0.0001
    const { x: a, y: b, z: c } = axis.normalize()
    const { rest, p, stream } = this
    const k = this.flying ? power : 0
    for (let i = 0; i < rest.length; i += 3) {
      const x = rest[i],
        y = rest[i + 1],
        z = rest[i + 2]
      const u = a * x + b * y + c * z
      const across = k * (0.145 * u - 0.098)
      const along = k * (0.205 * u - 0.218 * u * u + 0.014) - across * u
      const dx = a * along + x * across,
        dy = b * along + y * across,
        dz = c * along + z * across
      p[i] += dx - stream[i]
      p[i + 1] += dy - stream[i + 1]
      p[i + 2] += dz - stream[i + 2]
      stream[i] = dx
      stream[i + 1] = dy
      stream[i + 2] = dz
    }
  }

  // The contact patch stops first. Material behind it carries on towards the
  // wall, and the pressure constraint displaces the shoulders sideways.
  impact(inward, strength) {
    const { p, velocity } = this
    const { x: a, y: b, z: c } = inward
    let front = 0.5
    for (let i = 0; i < p.length; i += 3) front = Math.max(front, -(a * p[i] + b * p[i + 1] + c * p[i + 2]))
    for (let i = 0; i < p.length; i += 3) {
      const u = -(a * p[i] + b * p[i + 1] + c * p[i + 2]) / front
      const stop = Math.max(0, (u - 0.24) / 0.76)
      const speed = (0.8 + 7.6 * strength) * stop * stop - 1.25 * strength * (1 - stop)
      velocity[i] += a * speed
      velocity[i + 1] += b * speed
      velocity[i + 2] += c * speed
    }
  }

  // In the moving rig frame the surface lags changes in linear and angular
  // velocity. Bound angular speeds for an instant, edge-to-edge mouse flick.
  inertia(v) {
    const last = (this.lastMotion ??= {})
    const change = (k, gain) => {
      const previous = last[k] || 0
      last[k] = Math.max(-6, Math.min(6, v[k]))
      return gain * (previous - last[k])
    }
    const x = change('x', 0.22),
      y = change('y', 0.22),
      s = change('stretch', 0.25)
    const a = change('pitch', 0.12),
      b = change('yaw', 0.12),
      c = change('roll', 0.18)
    const { rest, velocity } = this
    for (let i = 0; i < rest.length; i += 3) {
      const u = rest[i],
        w = rest[i + 1],
        z = rest[i + 2]
      velocity[i] += x + b * z - c * w - 0.5 * s * u
      velocity[i + 1] += y + c * u - a * z + s * w
      velocity[i + 2] += a * w - b * u - 0.5 * s * z
    }
  }

  advance(dt, wave = 0, phase = 0, twist = 0, pose) {
    this.time += Math.min(Math.max(dt, 0), 0.1)
    while (this.time + 1e-10 >= STEP) {
      this.step(wave, phase, twist, pose)
      this.time -= STEP
    }
  }

  step(wave, phase, twist, pose) {
    const { p, previous, rest, velocity, links, gradient } = this
    previous.set(p)
    const sine = Math.sin(phase),
      cosine = Math.cos(phase)
    const { perk = 0, curl = 0, sway = 0, arch = 0 } = pose || {}
    for (let i = 0; i < p.length; i += 3) {
      const ripple = wave * (rest[i] * sine + rest[i + 1] * cosine)
      for (let k = i; k < i + 3; k++) {
        p[k] += velocity[k] * STEP * damping + (rest[k] * (1 + ripple) + this.stream[k] - p[k]) * H2 * 265
      }
      // Drive broad material regions through the same springs as the grab.
      // Upper scallops perk and droop, the belly rounds and each side can
      // lead the other. Pinned patches still get the final constraint solve.
      const x = rest[i],
        y = rest[i + 1],
        z = rest[i + 2],
        top = Math.max(0, y)
      const cheek = top * top * (0.45 + 3.4 * x * x)
      p[i] +=
        H2 *
        265 *
        (-y * twist * z - curl * x * y * 0.18 + sway * (y * y - 0.18) * 0.12 + perk * cheek * x * 0.081)
      p[i + 1] +=
        H2 *
        265 *
        (x * twist * z + perk * cheek * 0.153 + sway * x * top * 0.2 + arch * (0.29 - x * x) * 0.17)
      p[i + 2] += H2 * 265 * (curl * (0.21 - y) * z * 0.19 - perk * top * z * 0.08)
    }

    // One compliant distance and pressure solve per short substep (unit masses).
    for (let i = 0; i < links.length; i += 3) {
      const a = links[i],
        b = links[i + 1]
      const x = p[a] - p[b],
        y = p[a + 1] - p[b + 1],
        z = p[a + 2] - p[b + 2]
      const len = Math.sqrt(x * x + y * y + z * z) || 1e-8
      const f = (links[i + 2] / len - 1) / (2 + strainCompliance)
      // Weak shear resistance keeps a compressed patch from turning inside out.
      const sx = x * f + 0.024 * (rest[a] - rest[b] - x)
      const sy = y * f + 0.024 * (rest[a + 1] - rest[b + 1] - y)
      const sz = z * f + 0.024 * (rest[a + 2] - rest[b + 2] - z)
      p[a] += sx
      p[a + 1] += sy
      p[a + 2] += sz
      p[b] -= sx
      p[b + 1] -= sy
      p[b + 2] -= sz
    }
    // Isotropic volume compensation preserves the direction of every face.
    // Local normal pressure can buckle a thin shell with opposing pins.
    const measured = volume(p, this.faces, gradient)
    const pressure = 1 + 0.82 * (Math.cbrt(this.capacity / Math.max(measured, this.capacity * 0.5)) - 1)
    for (let i = 0; i < p.length; i++) p[i] *= pressure

    for (const { read, sample, target, field } of this.handles) {
      read(sample)
      const x = target.x - sample[0],
        y = target.y - sample[1],
        z = target.z - sample[2]
      const gain = Math.min(0.92, 0.071 / (Math.sqrt(x * x + y * y + z * z) || 1))
      for (let i = 0; i < p.length; i += 3) {
        const f = field[i / 3] * gain
        p[i] += x * f
        p[i + 1] += y * f
        p[i + 2] += z * f
      }
    }
    for (let round = 0; round < 3; round++) {
      if (!strainLimit(p, this.faces, this.frames)) break
    }
    for (let i = 0; i < p.length; i++) velocity[i] = Math.max(-10, Math.min(10, (p[i] - previous[i]) / STEP))
  }
}
