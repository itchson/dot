import {
  BufferAttribute,
  DynamicDrawUsage,
  Matrix4,
  Mesh,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import { eyeX, eyeY, facePoint } from './shape.js'

// Live tangent frame of the cheek. The in-plane warp is a stretch followed
// by a curved shear. Its Jacobian determinant is 1+stretch, even during a
// blink, so a hard sideways tug cannot turn the lens inside out.
export function makeEye(body, material, side) {
  const x = eyeX * side,
    y = eyeY
  const socket = facePoint(x, y)
  const points = [
    socket,
    facePoint(x - 0.08, y),
    facePoint(x + 0.08, y),
    facePoint(x, y - 0.12),
    facePoint(x, y + 0.12),
  ].flatMap((v) => v.toArray())
  const bind = body.bind(points.slice())
  const tx = new Vector3(),
    ty = new Vector3(),
    n = new Vector3(),
    tmp = new Vector3()
  const basis = new Matrix4(),
    inverse = new Matrix4()
  const geometry = new SphereGeometry(1, 48, 32)
  const { position, normal } = geometry.attributes
  position.setUsage(DynamicDrawUsage)
  normal.setUsage(DynamicDrawUsage)
  const rest = position.array.slice()
  geometry.setAttribute('rest', new BufferAttribute(rest, 3))
  const mesh = new Mesh(geometry, material)
  mesh.userData.socket = socket
  const warp = new Vector4(0, 0, 0, 0),
    flex = new Vector2()
  let lastBend = 0,
    pin,
    echo = 0

  function update(dt, open, curve, width, cant = 0) {
    bind(points)
    mesh.position.fromArray(points)
    tx.fromArray(points, 6).sub(tmp.fromArray(points, 3))
    ty.fromArray(points, 12).sub(tmp.fromArray(points, 9))
    n.crossVectors(tx, ty).normalize()
    if (n.z < 0) n.negate()
    const sx = Math.min(1.45, Math.max(0.78, tx.length() / 0.163))
    const sy = Math.min(1.4, Math.max(0.82, ty.length() / 0.242))
    ty.normalize()
    tx.crossVectors(ty, n).normalize()
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(tx, ty, n))
    mesh.rotateZ(-side * cant)
    mesh.position.addScaledVector(n, 0.005)
    mesh.userData.height = 0.017 + 0.132 * open
    mesh.scale.set(0.088 * sx * width, mesh.userData.height * sy, 0.023 + 0.04 * open)
    mesh.updateMatrix()
    inverse.copy(mesh.matrix).invert()

    const bend = (curve * 0.029) / mesh.scale.y
    const active = body.handles.find((h) => h.side === side)
    if (active) {
      pin = active
      echo = 1
    } else echo *= Math.exp(-7 * dt)
    if (echo < 0.008) pin = null
    if (!pin && warp.x === 0 && warp.y === 0 && Math.abs(lastBend - bend) < 0.002) return lastBend

    let u = 0,
      v = 0,
      stretch = 0,
      shift = 0,
      tilt = 0,
      bow = 0
    if (pin) {
      // Read the same patch after release for real elastic follow-through.
      pin.read(pin.sample)
      tmp.fromArray(pin.sample).sub(pin.anchor)
      const dx = tmp.dot(tx),
        dy = tmp.dot(ty)
      const len = Math.hypot(dx, dy)
      const aspect = mesh.scale.x / Math.max(0.095, mesh.scale.y)
      const inv = 1 / (Math.hypot(dx, dy * aspect) || 1)
      u = dx * inv
      v = dy * aspect * inv
      const along = pin.lens.x * u + pin.lens.y * v
      const across = pin.lens.y * u - pin.lens.x * v
      const force = echo * Math.tanh(3.1 * len) * Math.min(1, open * 1.35)
      stretch = force * (0.4 + 0.31 * along)
      shift = force * 0.31
      tilt = force * 0.61 * across
      bow = force * (0.34 * across * across - 0.17)
    }
    warp.set(u, v, stretch, shift)
    flex.set(tilt, bow)
    for (let i = 0; i < rest.length; i += 3) {
      const x = rest[i],
        y = rest[i + 1],
        k = y * u - x * v,
        dot = x * u + y * v
      const pull = stretch * dot + shift + tilt * k + bow * (k * k - 0.35)
      const a = x + u * pull,
        b = y + v * pull
      position.array[i] = a
      position.array[i + 1] = b + bend * (0.5 - a * a)
      // Inverse transpose of both maps. This stays smooth across the UV seam.
      const slope = tilt + 2 * bow * k,
        f = dot / (1 + stretch)
      const nx = x - f * (stretch * u - v * slope),
        ny = y - f * (stretch * v + u * slope)
      normal.array[i] = nx + 2 * bend * a * ny
      normal.array[i + 1] = ny
    }
    position.needsUpdate = normal.needsUpdate = true
    geometry.boundingSphere = null
    lastBend = bend
    return bend
  }
  return { mesh, inverse, warp, flex, update }
}
