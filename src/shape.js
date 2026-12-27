import { BufferAttribute, BufferGeometry, DynamicDrawUsage, IcosahedronGeometry, Vector3 } from 'three'

// Estimated from the apparent radii of the six lobes in the supplied
// oblique view. The front image alone does not uniquely determine depth.
export const halfDepth = 0.465

// The six scallops taper away from the equator, leaving a convex face and back.
export function sculpt(x, y, z) {
  const ring = x * x + y * y
  const petal = Math.cos(6 * (Math.atan2(y, x) + 0.245))
  const u = 0.5 - 0.5 * petal
  const cleft = 0.425 * u + 0.28 * u * u + 0.295 * u ** 4
  const belt = ring * ring
  const r = 0.97 + belt * (0.04 - 0.152 * cleft)
  return new Vector3(x * r, y * r, z * (halfDepth + 0.186 * ring + belt * (0.136 + 0.036 * petal)))
}

// Weld triangle corners so the normals and the pressure surface have no seams.
export function shell(frequency) {
  const source = new IcosahedronGeometry(1, frequency - 1)
  const v = source.attributes.position
  const map = new Map(),
    indices = [],
    vertices = []
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i),
      z = v.getZ(i)
    const key = (Math.round(x * 8192) * 32768 + Math.round(y * 8192)) * 32768 + Math.round(z * 8192)
    if (!map.has(key)) {
      map.set(key, vertices.length / 3)
      sculpt(x, y, z).toArray(vertices, vertices.length)
    }
    indices.push(map.get(key))
  }
  source.dispose()
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(vertices), 3).setUsage(DynamicDrawUsage)
  )
  geometry.setAttribute('rest', new BufferAttribute(new Float32Array(vertices), 3))
  geometry.computeVertexNormals()
  geometry.attributes.normal.setUsage(DynamicDrawUsage)
  return geometry
}

export const eyeX = 0.2,
  eyeY = 0.146

// Invert the radial profile for a sample on the front of the face.
export function facePoint(x, y) {
  const rho = Math.hypot(x, y),
    a = Math.atan2(y, x)
  const u = Math.cos(a),
    v = Math.sin(a)
  let lo = 0,
    hi = 1,
    p
  for (let i = 0; i < 20; i++) {
    const r = (lo + hi) * 0.5
    p = sculpt(r * u, r * v, Math.sqrt(1 - r * r))
    if (p.x * u + p.y * v < rho) lo = r
    else hi = r
  }
  return p
}
