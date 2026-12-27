import { Group, Mesh, Quaternion, Vector2, Vector3 } from 'three'
import { SoftBody, volume } from './soft-body.js'
import { shell } from './shape.js'
import { makeEye } from './eye.js'
import { fleece, grainTexture, obsidian } from './materials.js'
import { makePile } from './pile.js'

export function makeDot(quality) {
  const body = new SoftBody()
  const group = new Group(),
    root = new Group()
  const direction = new Vector3(),
    inverse = new Quaternion()
  root.matrixAutoUpdate = false
  root.add(group)
  const geometry = shell(quality.detail)
  const skin = body.bind(geometry.attributes.rest.array)
  const eyes = obsidian()
  const left = makeEye(body, eyes, -1),
    right = makeEye(body, eyes, 1)
  const sockets = {
    eyeL: { value: left.inverse },
    eyeR: { value: right.inverse },
    bend: { value: new Vector2() },
    warpL: { value: left.warp },
    warpR: { value: right.warp },
    flexL: { value: left.flex },
    flexR: { value: right.flex },
  }
  const grain = grainTexture()
  const surface = new Mesh(geometry, fleece(sockets, grain))
  surface.frustumCulled = false
  const pile = makePile(geometry, sockets, quality.fibers, grain)
  group.add(surface, left.mesh, right.mesh, pile.mesh)

  function update(dt, pose, flight) {
    if (flight) {
      const { xx, xy, yy } = flight
      root.matrix.set(xx, xy, 0, 0, xy, yy, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
    }
    group.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ')
    if (pose.rotation) group.quaternion.premultiply(pose.rotation)
    group.position.set(pose.x, pose.y, 0)
    const width = pose.size / Math.sqrt(pose.stretch)
    group.scale.set(width, pose.size * pose.stretch, width)
    root.updateMatrixWorld(true)
    inverse.copy(group.quaternion).invert()
    if (flight) {
      // Screen +y is down. Transform movement back into material coordinates
      // every frame, so the wake stays behind Dot even during a full spin.
      body.flow(direction.set(flight.flowX, flight.flowY, 0).applyQuaternion(inverse))
    }
    for (const h of body.handles) {
      if (h.world) {
        h.world.z = group.localToWorld(h.target.copy(h.anchor)).z + (h.lift || 0)
        group.worldToLocal(h.target.copy(h.world))
        if (h.lens) h.target.lerp(h.anchor, 0.16)
      }
    }
    if (pose.velocity) body.inertia(pose.velocity)
    body.advance(dt, pose.wave, pose.phase, pose.twist, pose)
    const { position, normal } = geometry.attributes
    skin(position.array)
    // The volume gradient already sums area-weighted triangle normals.
    const n = normal.array
    volume(position.array, geometry.index.array, n)
    for (let i = 0; i < n.length; i += 3) {
      const inv = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1)
      n[i] *= inv
      n[i + 1] *= inv
      n[i + 2] *= inv
    }
    position.needsUpdate = normal.needsUpdate = true
    geometry.boundingSphere = null
    sockets.bend.value.set(
      left.update(dt, pose.left, pose.curve, pose.eyeWidth, pose.eyeTilt),
      right.update(dt, pose.right, pose.curve, pose.eyeWidth, pose.eyeTilt)
    )
    pile.update()
  }

  // Project the current shape, including the hair allowance, onto the walls.
  const bounds = [1, 1, 1, 1]
  function measure() {
    const m = group.matrixWorld.elements,
      p = geometry.attributes.position.array
    let left = 0,
      right = 0,
      up = 0,
      down = 0
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] * m[0] + p[i + 1] * m[4] + p[i + 2] * m[8] + m[12]
      const y = p[i] * m[1] + p[i + 1] * m[5] + p[i + 2] * m[9] + m[13]
      left = Math.max(left, -x)
      right = Math.max(right, x)
      up = Math.max(up, y)
      down = Math.max(down, -y)
    }
    bounds[0] = left + 0.024
    bounds[1] = up + 0.024
    bounds[2] = right + 0.024
    bounds[3] = down + 0.024
    return bounds
  }

  function impact(nx, ny, strength) {
    body.impact(direction.set(nx, -ny, 0).applyQuaternion(inverse), strength)
  }
  return { body, group, root, surface, pile, update, measure, impact }
}
