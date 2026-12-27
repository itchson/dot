import { Raycaster, Vector3 } from 'three'
import { facePoint } from './shape.js'

const limit = (x, cap) => Math.max(-cap, Math.min(cap, x))

// Limit the gesture once in the plane where it started. Re-evaluating this
// limit in the animated pose would cause an already pinned spot to drift.
export function pull(h, x, y, handles) {
  const dx = x - h.base.x,
    dy = y - h.base.y
  const radial = dx * h.axis.x + dy * h.axis.y
  const shear = Math.max(0, dx * dx + dy * dy - radial * radial)
  // Other stretched lobes already use some of the shell's available slack.
  // Keep existing pins fixed and gently resist an additional long pull.
  let used = 0
  for (const p of handles)
    if (p !== h && p.world) {
      used += (p.world.x - p.base.x) ** 2 + (p.world.y - p.base.y) ** 2
    }
  const reach = 1.18 / Math.sqrt(1 + 0.49 * used)
  const load = Math.sqrt(shear / 0.19 + (radial / (radial < 0 ? 0.365 : reach)) ** 2)
  const f = load < 0.76 ? 1 : (0.76 + 0.24 * Math.tanh((load - 0.76) / 0.24)) / load
  h.world.x = h.base.x + dx * f
  h.world.y = h.base.y + dy * f
  h.lift = 0.19 * Math.sqrt(shear) * f
  // Preserve the order of neighboring patches when pulling them together.
  for (const other of handles) {
    if (h === other) continue
    const a = h.base.x - other.base.x,
      b = h.base.y - other.base.y
    const length = Math.hypot(a, b)
    if (length < 0.08 || length > 1.32) continue
    const u = a / length,
      v = b / length
    const px = h.world.x - other.world.x,
      py = h.world.y - other.world.y
    const along = Math.max(length * 0.58, Math.min(length * 2.94, px * u + py * v))
    const across = limit(py * u - px * v, length * 0.96)
    h.world.x = other.world.x + along * u - across * v
    h.world.y = other.world.y + along * v + across * u
  }
  const length = Math.hypot(h.world.x - h.base.x, h.world.y - h.base.y)
  if (length > reach) h.world.lerp(h.base, 1 - reach / length)
}

// Both the native desktop and browser preview send the same pointer samples.
export function interactions(dot, flight, motion, menu, refresh = () => {}) {
  const { body, group, surface, sound } = dot
  const raycaster = new Raycaster()
  const pointers = new Map()
  const targets = group.children.slice(0, 3)
  let shift = false,
    sticky = false
  let lastTap = -Infinity

  function state() {
    refresh(shift, sticky, pointers.size, body.handles.length)
  }

  function pick(x, y) {
    raycaster.ray.origin.set(x, y, 5)
    raycaster.ray.direction.set(0, 0, -1)
    group.updateMatrixWorld()
    const hit = raycaster.intersectObjects(targets, false)[0]
    if (!hit) return
    // Barycentrics on the *deformed* surface recover the original material
    // point, including which part of a curved or blinking eye was picked.
    const { a, b, c } = hit.face,
      w = hit.barycoord
    const rest = hit.object.geometry.attributes.rest
    const anchor = new Vector3()
      .fromBufferAttribute(rest, a)
      .multiplyScalar(w.x)
      .addScaledVector(new Vector3().fromBufferAttribute(rest, b), w.y)
      .addScaledVector(new Vector3().fromBufferAttribute(rest, c), w.z)
    if (hit.object === surface) return { anchor, side: 0 }
    const { socket, height } = hit.object.userData
    return {
      side: Math.sign(socket.x),
      lens: anchor,
      anchor: facePoint(socket.x + 0.088 * anchor.x, socket.y + height * anchor.y),
    }
  }

  function attach(anchor, side, lens) {
    const near = body.handles.find(
      (h) => (side && side === h.side) || ((!side || !h.side) && h.anchor.distanceToSquared(anchor) < 0.065)
    )
    if (near) {
      if (lens) {
        near.side = side
        near.lens = lens
      }
      return near
    }
    if (body.handles.length >= 6) return
    const h = body.grab(anchor)
    h.side = side
    h.lens = lens
    h.world = group.localToWorld(h.target.clone())
    h.base = group.localToWorld(anchor.clone())
    h.axis = group.localToWorld(anchor.clone()).sub(group.position).setZ(0)
    h.axis.divideScalar(Math.max(0.66, h.axis.length()))
    return h
  }

  function down({ x, y, t, button, id = 0, shiftKey = false, touch = false, localX, localY }) {
    const u = (localX ?? x - flight.x) / flight.radius
    const v = -(localY ?? y - flight.y) / flight.radius
    const hit = pick(u, v)
    if (!hit || (button !== 0 && button !== 2)) return false
    sound?.wake()
    motion.mind.engage()
    shift = shiftKey
    const drag = { ...hit, x, y, moved: false, touch, pinned: shift || sticky }
    if (button === 2 || touch || sticky) {
      if (flight.grip) return false
      flight.stop()
      const h = attach(hit.anchor, hit.side, hit.lens)
      if (!h || [...pointers.values()].some((d) => d.h === h)) return false
      drag.h = h
      drag.start = h.world.clone()
    } else {
      if (pointers.size) return false
      flight.grab(x, y, t)
    }
    pointers.set(id, drag)
    state()
    return true
  }

  function move({ x, y, t, id = 0, touch = false }) {
    const d = pointers.get(id)
    if (!d) {
      if (!touch && !shift && !pointers.size) {
        const dx = (x - flight.x) / flight.radius,
          dy = (flight.y - y) / flight.radius
        if (dx * dx + dy * dy < 8 && Math.hypot(flight.vx, flight.vy) < flight.radius * 1.3) {
          motion.look(Math.tanh(dx), Math.tanh(dy))
        }
      }
      return
    }
    const dx = x - d.x,
      dy = y - d.y
    if (!d.moved && dx * dx + dy * dy < 9) return
    d.moved = true
    if (d.h) {
      pull(d.h, d.start.x + dx / flight.radius, d.start.y - dy / flight.radius, body.handles)
    } else flight.move(x, y, t)
  }

  function poke(anchor = facePoint(0, 0), side = 0) {
    const vector = new Vector3(0, 0, -1).applyQuaternion(group.quaternion.clone().invert())
    body.impulse(anchor, vector.multiplyScalar(motion.reduced ? 1.8 : 4.5))
    motion.tap(side)
    sound?.poke(side)
  }

  function up(e) {
    const id = e.id ?? 0,
      d = pointers.get(id)
    if (!d) return
    if (!e.cancel) move(e)
    pointers.delete(id)
    if (d.h) {
      if (e.cancel || !d.moved || !(sticky || e.shiftKey)) {
        body.release(d.h)
        if (d.moved && !e.cancel) {
          const stored = Math.hypot(d.h.world.x - d.start.x, d.start.y - d.h.world.y)
          sound?.release(stored, d.side)
          if (!d.pinned && !body.handles.length) {
            const dx = e.x - d.x,
              dy = e.y - d.y
            const reach = Math.hypot(dx, dy)
            if (reach) flight.launch((stored * dx) / reach, (stored * dy) / reach, reach / flight.radius)
          }
          motion.release(stored)
        } else if (!e.cancel && !d.touch && !e.shiftKey) menu()
        else if (!e.cancel) poke(d.anchor, d.side)
      }
    } else if (d.moved && !e.cancel) {
      flight.drop(e.x, e.y, e.t)
    } else {
      flight.stop()
      if (!e.cancel) {
        if (e.t - lastTap < 335) {
          spin()
          lastTap = -Infinity
        } else {
          poke(d.anchor, d.side)
          lastTap = e.t
        }
      }
    }
    if (!e.cancel && !motion.reduced && Math.hypot(flight.vx, flight.vy) > flight.radius * 9) {
      motion.spin(flight.vx, flight.vy)
    }
    state()
  }

  function reset() {
    sticky = shift = false
    sound?.quiet()
    if (flight.grip) flight.stop()
    if (body.handles.length) {
      motion.release()
      motion.mind.react('rest', 1.9)
    }
    body.release()
    pointers.clear()
    motion.attention = 10
    state()
  }

  function hold(pressed) {
    shift = pressed
    if (shift || sticky) for (const d of pointers.values()) d.pinned = true
    if (!pressed && !sticky) {
      const held = [...pointers.values()].map((d) => d.h)
      let tension = 0
      for (const h of body.handles)
        if (!held.includes(h)) {
          if (h.world) tension += Math.hypot(h.world.x - h.base.x, h.world.y - h.base.y)
          body.release(h)
        }
      if (tension) motion.release(tension)
      sound?.release(tension)
    }
    state()
  }

  function spin() {
    if (motion.turning) return
    motion.mind.engage()
    motion.spin()
    sound?.wake()
    sound?.air(0.47)
    sound?.say('whee', 0.21, 1.23)
  }

  function select(index) {
    if (motion.mode !== index) sound?.mood(index)
    motion.select(index)
  }

  function nudge(x, y, step) {
    sound?.wake()
    flight.stop()
    const h = attach(facePoint(0.72 * x, 0.72 * y))
    if (h) pull(h, h.world.x + x * step, h.world.y + y * step, body.handles)
    state()
  }

  state()
  return {
    down,
    move,
    up,
    poke,
    hold,
    nudge,
    reset,
    spin,
    select,
    pin() {
      sticky = !sticky
      hold(shift)
    },
    get active() {
      return pointers.size > 0
    },
  }
}
