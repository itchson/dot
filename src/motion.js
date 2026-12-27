import { Quaternion, Vector3 } from 'three'
import { Companion } from './companion.js'
import { expression } from './expression.js'

const { sin, cos, exp, min, max } = Math
const smooth = (x) => {
  x = min(1, max(0, x))
  return x * x * (3 - 2 * x)
}
const blend = (a, b, rate, dt) => b + (a - b) * exp(-rate * dt)
const pulse = (t, center, width) => exp(-(((t - center) / width) ** 2))

// The channels are shared between all states. Only their weights change.
// Reactions are layered over the breathing cycle instead of resetting it.
export class Motion {
  time = 0
  mood = 0
  mode = 4
  mind = new Companion()
  weights = [1, 0, 0, 0]
  sinceChange = 5
  playTime = 0
  sinceTap = 5
  sinceRelease = 5
  attention = 5
  gazeX = 0
  gazeY = 0
  focus = 0
  nextBlink = 2.7
  blinkStart = -2
  held = 0
  reduced = false
  velocity = {}
  rotation = new Quaternion()
  axis = new Vector3()
  turning = false
  nextTurn = 12
  sequence = 0
  speed = 0
  travelX = 0
  travelY = 0

  select(index) {
    this.mode = index
    this.mind.engage()
    if (index === 4) index = 0
    if (index === 2 && this.weights[2] < 0.03) this.playTime = 0
    this.mood = index
    this.sinceChange = 0
    this.nextTurn = this.time + [18, 5.2, 1.9, Infinity][index]
  }

  spin(vx = 0, vy = 0) {
    if (this.turning) return
    const speed = Math.hypot(vx, vy)
    if (speed) {
      this.axis.set(vy / speed, vx / speed, (-0.32 * vx) / speed).normalize()
      this.duration = 1.21 - 0.47 * min(1, speed / 4400)
    } else {
      const axes = [
        [-0.13, 1, 0.18],
        [0.94, -0.24, 0.33],
        [0.22, -0.53, 0.86],
      ]
      this.axis.fromArray(axes[this.sequence++ % axes.length]).normalize()
      this.duration = this.mood === 2 ? 1.08 : 1.48
    }
    this.turning = true
    this.turnTime = 0
    this.nextTurn = this.time + [32, 14, 6.6, Infinity][this.mood] * (0.85 + 0.38 * Math.random())
  }

  // Keep a full revolution outside the gaze blend. Interpolating two identical
  // endpoint quaternions would take the shortest path and skip the entire turn.
  turn(dt, held, flight) {
    const carried = !!flight?.grip
    const vx = flight?.vx || 0,
      vy = flight?.vy || 0
    const travel = Math.hypot(vx, vy)
    const effort = this.reduced || flight?.grip?.still > 0.075 ? 0 : min(1, travel / 2300)
    this.speed = blend(this.speed, effort, 12, dt)
    this.travelX = blend(this.travelX, (effort * vx) / (travel || 1), 9, dt)
    this.travelY = blend(this.travelY, (effort * vy) / (travel || 1), 9, dt)
    if (
      this.mode !== 4 &&
      !held &&
      !carried &&
      !this.reduced &&
      this.time > this.nextTurn &&
      this.sinceTap > 1.5
    )
      this.spin()
    if (!this.turning) return 0
    if (!held && !carried) this.turnTime += dt
    const u = min(1, this.turnTime / this.duration)
    const sweep = smooth((u - 0.085) / 0.77)
    const anticipate = pulse(u, 0.1, 0.067) * smooth(u / 0.085)
    const follow = pulse(u, 0.865, 0.082) * smooth((1 - u) / 0.12)
    this.rotation.setFromAxisAngle(this.axis, 2 * Math.PI * sweep - 0.19 * anticipate + 0.24 * follow)
    if (u === 1) {
      this.turning = false
      this.rotation.identity()
    }
    return sin(Math.PI * u) ** 2
  }

  look(x, y) {
    const distance = Math.hypot(x - (this.aimX ?? x), y - (this.aimY ?? y))
    const speed = distance / Math.max(this.attention, 0.026)
    if (distance > 0.012 || this.attention > 0.2) this.mind.sense(x, y, speed)
    this.aimX = x
    this.aimY = y
    this.attention = 0
  }

  tap(side = 0) {
    this.mind.tap()
    this.tapSide = side
    this.sinceTap = 0
  }

  release(force) {
    if (force != null) this.mind.release(force)
    this.sinceRelease = 0
  }

  // Solve critically damped channels in closed form, preserving both pose and
  // velocity through interruptions. Lids respond faster than the body mass.
  follow(goal, dt) {
    const out = (this.out ??= { ...goal, velocity: this.velocity })
    for (const k in goal) {
      const speed = k === 'left' || k === 'right' || k === 'curve' ? 78 : 39
      const decay = exp(-speed * dt)
      const delta = out[k] - goal[k],
        v = this.velocity[k] || 0
      const offset = (v + speed * delta) * dt
      this.velocity[k] = (v - speed * offset) * decay
      out[k] = goal[k] + (delta + offset) * decay
    }
    return out
  }

  pose(dt, held, flight) {
    this.time += dt
    this.sinceChange += dt
    this.playTime += dt
    this.sinceTap += dt
    this.sinceRelease += dt
    this.attention += dt
    const auto = this.mode === 4
    const mind = this.mind.step(dt, held, flight, auto)
    if (auto) {
      this.mood = mind.state === 'sleep' ? 3 : 0
      if (mind.state === 'roll' && mind.changed && !this.reduced) this.spin()
    }
    const e = expression(mind, auto, this.reduced)
    const arc = this.turn(dt, held, flight)
    const t = this.reduced ? 0 : this.time
    const a = this.reduced ? 5 : this.sinceChange
    // A new blend starts at the current mixture, even mid-gesture.
    const rate = this.reduced ? 20 : 5.8
    for (let i = 0; i < 4; i++) this.weights[i] = blend(this.weights[i], +(i === this.mood), rate, dt)
    const [calm, curious, play, sleep] = this.weights
    this.held = blend(this.held, +held, 9, dt)
    const free = 1 - 0.68 * this.held
    const alive = this.reduced ? 0 : free
    const attentive = (1 - smooth((this.attention - 1.6) / 1.8)) * (1 - sleep) * alive
    this.focus = blend(this.focus, attentive, 6.6, dt)
    this.gazeX = blend(this.gazeX, (this.aimX || 0) * attentive, 6.6, dt)
    this.gazeY = blend(this.gazeY, (this.aimY || 0) * attentive, 6.6, dt)

    if (t >= this.nextBlink) {
      this.blinkStart = t
      this.nextBlink = t + 2.6 + 2.7 * Math.random()
      this.doubleBlink = Math.random() < 0.2
    }
    const blinkAt = (s) => smooth(s / 0.074) * (1 - smooth((s - 0.098) / 0.125))
    const blink = max(
      blinkAt(t - this.blinkStart),
      this.doubleBlink ? blinkAt(t - this.blinkStart - 0.295) : 0
    )
    const tap = pulse(this.sinceTap, 0.14, 0.095)
    const relief = pulse(this.sinceRelease, 0.13, 0.092)
    const surprised = pulse(this.sinceRelease, 0.4, 0.16)
    const breathe = sin(t * 1.93 + 0.32 * sin(t * 0.74))
    const slow = sin(1.38 * t)
    const drift = sin(0.86 * t)
    const lift = pulse(a, 0.365, 0.15) - 0.39 * pulse(a, 0.116, 0.086)
    const hopTime = this.reduced ? 2 : this.playTime % 3.9
    const hop = play * (pulse(hopTime, 0.38, 0.159) + 0.68 * pulse(hopTime, 0.88, 0.136))
    const land =
      play * (pulse(hopTime, 0.15, 0.084) + pulse(hopTime, 0.627, 0.086) + 0.58 * pulse(hopTime, 1.07, 0.092))
    const grin = this.reduced
      ? play
      : play * smooth((hopTime - 0.18) / 0.13) * (1 - smooth((hopTime - 0.89) / 0.29))
    const tilt = Math.tanh(2.9 * cos(t * 1.29)) * curious
    const peek = (auto ? 0 : calm * 0.55 + curious) * pulse(t % 8.7, 5.4, 0.91) * (1 - this.focus) * (1 - arc)
    const breath = (1 - sleep) * breathe + sleep * slow
    const wake = sleep * pulse(this.sinceTap, 0.46, 0.26)
    const shut = max(0, sleep - wake)
    const squint = max(blink, grin, relief * 0.87)
    const eye =
      (1 - shut) * (1 + 0.17 * curious + 0.095 * surprised + 0.1 * this.held - 0.06 * play) * (1 - squint)
    const wink = (side) => 1 - tap * (this.tapSide === -side ? 0.15 : 1)

    const out = this.follow(
      {
        x: e.x + alive * (0.017 * drift + play * 0.078 * sin(t * 3.36) + 0.035 * tilt),
        y:
          e.y +
          alive *
            (0.041 * breath +
              0.015 * sin(t * 0.77) +
              0.19 * hop -
              0.05 * land +
              0.082 * lift * (1 - play) -
              0.063 * sleep -
              0.044 * tap +
              0.049 * surprised +
              0.1 * arc +
              0.038 * peek),
        yaw:
          e.yaw -
          0.36 +
          0.34 * this.focus +
          (0.41 + 0.2 * curious) * this.gazeX +
          alive *
            (0.083 * sin(t * 0.88) +
              0.055 * sin(t * 0.39) +
              play * 0.24 * sin(t * 3.36) +
              0.17 * tilt +
              0.49 * peek +
              0.42 * this.travelX),
        pitch:
          e.pitch -
          0.036 -
          0.29 * this.gazeY +
          0.146 * sleep +
          alive * (0.039 * slow + 0.075 * tap - 0.083 * hop - 0.088 * curious + 0.33 * this.travelY),
        roll:
          e.roll +
          0.085 +
          0.15 * sleep +
          0.18 * tilt -
          0.072 * this.gazeX +
          alive *
            (0.034 * sin(t * 1.36) +
              0.164 * play * sin(t * 3.36) -
              0.085 * lift +
              0.1 * tap * (this.tapSide || 1) -
              0.21 * this.travelX -
              0.18 * peek),
        size:
          1 +
          e.size +
          alive *
            (0.009 * breath +
              0.017 * surprised +
              0.02 * curious +
              0.115 * peek +
              0.135 * arc -
              0.079 * this.speed),
        stretch:
          1 +
          e.stretch -
          0.067 * sleep +
          0.025 * curious +
          alive *
            (0.016 * breath +
              0.028 * sleep * slow +
              0.064 * hop -
              0.107 * land +
              0.047 * lift -
              0.058 * tap -
              0.037 * relief),
        wave:
          alive *
          (0.012 * calm + 0.025 * curious + 0.04 * play + 0.006 * sleep + 0.042 * surprised + 0.045 * arc),
        twist: alive * (0.18 * arc + 0.047 * play * sin(t * 3.36) + 0.076 * this.travelX),
        phase: t * 2.7,
        left: min(1.35, eye * wink(-1) * max(0, e.open - e.wink)),
        right: min(1.35, eye * wink(1) * max(0, e.open + e.wink)),
        curve: max(-1.14, min(1.14, e.curve + grin - shut + 0.45 * tap * (1 - sleep))),
        eyeWidth: 1 + e.width + 0.077 * curious + 0.04 * this.held + 0.07 * grin,
        eyeTilt: e.tilt,
        perk: e.perk + 0.45 * hop - 0.4 * land,
        curl: e.curl,
        sway: e.sway + 0.27 * tilt,
        arch: e.arch,
      },
      dt
    )
    out.rotation = this.rotation
    return out
  }
}
