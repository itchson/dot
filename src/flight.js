const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
const length = Math.hypot

// Use screen coordinates (logical pixels, y down). A drag can cross a monitor
// seam. A throw bounces inside the work area in which the object was released.
export class Flight {
  vx = 0
  vy = 0
  grip = null
  area = 0
  compression = 0
  rate = 0
  stretch = 0
  flowX = 0
  flowY = 0
  xx = 1
  yy = 1
  xy = 0
  dx = 1
  dy = 0
  hit = () => {}

  layout(areas, radius, primary = 0) {
    this.areas = areas
    this.radius = radius
    if (this.x == null) this.center(primary)
    this.area = this.nearest(this.x, this.y)
  }

  nearest(x, y) {
    let best = Infinity,
      index = 0
    this.areas.forEach(([l, t, r, b], i) => {
      const d = (x - clamp(x, l, r)) ** 2 + (y - clamp(y, t, b)) ** 2
      if (d < best) {
        best = d
        index = i
      }
    })
    return index
  }

  center(index = this.area) {
    this.stop()
    this.area = index
    const [l, t, r, b] = this.areas[index]
    this.x = (l + r) / 2
    this.y = (t + b) / 2
    this.compression = this.rate = this.stretch = 0
    this.flowX = this.flowY = 0
  }

  stop() {
    this.vx = this.vy = 0
    this.grip = null
  }

  grab(x, y, t) {
    this.stop()
    this.grip = { x: x - this.x, y: y - this.y, still: 0, trail: [{ x, y, t }] }
  }

  move(x, y, t) {
    const g = this.grip
    if (!g) return
    this.x = x - g.x
    this.y = y - g.y
    this.area = this.nearest(this.x, this.y)
    const list = g.trail
    g.still = 0
    // Receivers may get no mouse events during a long pause before a flick.
    // Start a new velocity trace instead of inferring speed across the gap.
    if (t - list.at(-1).t > 105) {
      list.splice(0, list.length, { x, y, t })
    } else if (t > list.at(-1).t || (list.length === 1 && (list[0].x !== x || list[0].y !== y))) {
      // A fast flick can arrive within one native clock tick.
      list.push({ x, y, t })
    } else Object.assign(list.at(-1), { x, y })
    while (list.length > 2 && list[1].t < t - 92) list.shift()
    // A short time window retains a quick flick but cancels momentum if the
    // pointer came to rest before release. No dependency on display refresh.
    const first = list[0]
    const span = Math.max(12, t - first.t)
    this.vx = ((x - first.x) * 1000) / span
    this.vy = ((y - first.y) * 1000) / span
    const speed = length(this.vx, this.vy)
    const cap = clamp(this.radius * 39, 3400, 7400)
    if (speed > cap) {
      this.vx *= cap / speed
      this.vy *= cap / speed
    }
  }

  drop(x, y, t) {
    if (!this.grip) return
    const last = this.grip.trail.at(-1)
    const gap = length(last.x - x, last.y - y) < 3 ? t - last.t : 0
    this.move(x, y, t)
    const carry = clamp((100 - gap) / 70, 0, 1)
    this.vx *= carry
    this.vy *= carry
    this.grip = null
    if (length(this.vx, this.vy) < 88) this.stop()
  }

  // An elastic pull stores energy even while the cursor is motionless.
  // Aim along the final pull, not the last mouse sample or the recoil.
  launch(dx, dy, tension) {
    this.stop()
    const extension = length(dx, dy)
    if (extension <= 0.048) return
    const [l, t, r, b] = this.areas[this.area]
    const cap = clamp(1.44 * length(r - l, b - t), 2400, 6000)
    const load = Math.min(1, (extension + 0.415 * Math.max(0, tension - extension) - 0.048) / 1.12)
    const speed = cap * load ** 1.23
    this.vx = (dx / extension) * speed
    this.vy = (dy / extension) * speed
  }

  bounce(axis, normal) {
    const horizontal = axis === 'vx'
    const speed = -this[axis] * normal
    if (speed <= 0) return
    const energy = Math.min(1, speed / (this.radius * 18))
    this[axis] = speed < 58 ? 0 : normal * speed * (0.6 + 0.21 * energy)
    if (speed < 58) return
    this.rate = (horizontal ? -1 : 1) * (0.45 + 5.9 * energy)
    this.hit(horizontal ? normal : 0, horizontal ? 0 : normal, energy)
  }

  advance(dt, bounds = [1, 1, 1, 1]) {
    const [l, t, r, b] = this.areas[this.area]
    const minX = l + this.radius * bounds[0],
      minY = t + this.radius * bounds[1]
    const maxX = r - this.radius * bounds[2],
      maxY = b - this.radius * bounds[3]
    dt = Math.min(0.1, Math.max(dt, 0))
    const steps = Math.max(1, Math.ceil(dt * 120))
    const h = dt / steps
    const decay = Math.exp(-1.08 * h)
    // A stretched silhouette can span both edges on a narrow screen.
    // Stop only the blocked axis, avoiding a cascade of phantom impacts.
    if (!this.grip && minX >= maxX) this.vx = 0
    if (!this.grip && minY >= maxY) this.vy = 0
    for (let i = 0; i < steps; i++) {
      if (!this.grip) {
        this.x += (this.vx * (1 - decay)) / 1.08
        this.y += (this.vy * (1 - decay)) / 1.08
        this.vx *= decay
        this.vy *= decay
        if (this.x < minX) this.bounce('vx', 1)
        if (this.x > maxX) this.bounce('vx', -1)
        if (this.y < minY) this.bounce('vy', 1)
        if (this.y > maxY) this.bounce('vy', -1)
        this.x = minX > maxX ? (l + r) / 2 : clamp(this.x, minX, maxX)
        this.y = minY > maxY ? (t + b) / 2 : clamp(this.y, minY, maxY)
        if (length(this.vx, this.vy) < 16) this.stop()
      }
      this.rate -= h * (355 * this.compression + 14 * this.rate)
      this.compression += h * this.rate
    }
    if (this.grip) this.grip.still += dt
    const speed = length(this.vx, this.vy)
    const amount = this.grip?.still > 0.08 ? 0 : Math.min(1, speed / (this.radius * 17))
    this.stretch += (0.072 * amount - this.stretch) * (1 - Math.exp(-18 * dt))
    if (speed > 20) {
      this.dx = this.vx / speed
      this.dy = -this.vy / speed
    }
    const follow = 1 - Math.exp(-13 * dt)
    this.flowX += (this.dx * amount - this.flowX) * follow
    this.flowY += (this.dy * amount - this.flowY) * follow
    // Symmetric 2D stretch along the velocity, plus a spring along the wall
    // normal. Normalize its determinant to keep the apparent volume stable.
    const s = this.stretch + this.stretch / (1 + this.stretch)
    const base = 1 / (1 + this.stretch)
    const a = base + s * this.dx * this.dx + this.compression
    const d = base + s * this.dy * this.dy - this.compression
    const c = s * this.dx * this.dy
    const scale = 1 / Math.sqrt(Math.max(0.5, a * d - c * c))
    this.xx = a * scale
    this.yy = d * scale
    this.xy = c * scale
  }
}
