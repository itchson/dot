// Auto is a small priority behavior tree. All clocks are simulation seconds.
// The controller sets intentions only. The animator and particle rig own pose.
const clamp = (x) => Math.max(0, Math.min(1, x))

export class Companion {
  constructor(random = Math.random) {
    this.random = random
    this.napAt = 69 + random() * 21
  }

  time = 0
  quiet = 0
  age = 0
  state = 'rest'
  excitement = 0
  stress = 0
  sleepiness = 0
  reaction = ''
  until = 0
  hitAt = -10
  alertAt = -10
  seen = -10
  next = 4.2
  targetX = 0
  targetY = 0
  side = 1
  count = 0
  plan = 'rest'
  previous = ''
  soundHistory = []
  lastCall = -10
  silent = 0

  react(name, seconds) {
    this.reaction = name
    this.until = this.time + seconds
    this.plan = 'rest'
    this.next = this.until + 2 + 3 * this.random()
  }

  engage() {
    const waking = this.state === 'sleep' || this.state === 'yawn'
    this.quiet = 0
    this.sleepiness = 0
    if (waking) this.react('wake', 1.46)
    else if ((this.reaction !== 'wake' || this.time > this.until) && this.state !== 'held') {
      this.plan = 'rest'
      this.next = this.time + 2 + 3 * this.random()
    }
  }

  sense(x, y, speed) {
    this.targetX = x
    this.targetY = y
    this.seen = this.time
    if (Math.abs(x) > 0.12) this.side = Math.sign(x)
    if (speed > 7.5 && this.time - this.alertAt > 4 && this.time - this.hitAt > 2) {
      this.alertAt = this.time
      this.stress = clamp(this.stress + 0.23)
      this.engage()
      this.react('startle', 0.94)
    } else if (this.state === 'sleep' || this.state === 'yawn') {
      if (Math.hypot(x, y) < 0.72 && speed > 0.46) this.engage()
    } else if (speed > 0.18) {
      this.quiet = 0
      if (speed < 2.4) this.stress = Math.max(0, this.stress - 0.018)
    }
  }

  tap() {
    this.engage()
    this.stress *= 0.42
    this.excitement = clamp(this.excitement + 0.36)
    if (this.reaction !== 'wake' || this.time > this.until) {
      this.react(this.excitement > 0.55 ? 'delight' : 'hello', 1.53)
    }
  }

  release(force) {
    this.engage()
    this.excitement = clamp(this.excitement + 0.13 + 0.31 * force)
    if (this.stress > 0.73) this.react('sulk', 2.1)
    else this.react(this.excitement > 0.62 ? 'delight' : 'surprise', 1.22)
  }

  impact(nx, ny, force) {
    if (this.time - this.hitAt < 0.058 || force < 0.085) return
    this.hitAt = this.time
    this.side = nx || this.side
    this.hitY = ny
    this.impactForce = force
    this.stress = clamp(this.stress + 0.11 + 0.33 * force)
    this.excitement = clamp(this.excitement + 0.21 * force)
    if (this.stress > 0.67) this.react('sulk', 3.2)
    else if (force > 0.64 && this.excitement < 0.55) this.react('startle', 1.15)
    else this.react(this.excitement > 0.52 ? 'delight' : 'surprise', 1.04)
  }

  // Choose an occasional voice for a wall impact. Exclude the two most recent
  // reaction families, so switching takes cannot repeat the same "oof".
  wallVoice(force, mode) {
    const now = this.time
    if (force < 0.115 || now - this.lastCall < 0.53) return
    const chance = 0.26 + 0.45 * force + 0.11 * this.excitement
    if (this.random() > chance && this.silent++ < 2) return
    let choices
    if (mode === 3) choices = ['mmph', 'huff', 'pip']
    else if (mode === 2 || (this.excitement > 0.57 && this.stress < 0.68))
      choices = ['ha', 'ah', 'chuckle', 'pip', 'whoa']
    else if (this.stress > 0.65) choices = ['mmph', 'huff', 'oof', 'eep']
    else if (force > 0.6) choices = ['oof', 'whoa', 'eep', 'mmph', 'ah']
    else if (force > 0.32) choices = ['hup', 'oof', 'ha', 'mmph', 'pip']
    else choices = ['pip', 'mmph', 'ah', 'hup']
    const pool = choices.filter((name) => !this.soundHistory.includes(name))
    const key = pool[Math.floor(this.random() * pool.length)]
    this.soundHistory = [key, ...this.soundHistory.slice(0, 1)]
    this.silent = 0
    this.lastCall = now
    return key === 'oof' && this.random() < 0.5 ? 'uff' : key
  }

  // High-priority actions preempt autonomous gestures immediately. Sleep is
  // driven by time without engagement, with a later bedtime after lively play.
  choose(held, carried, travel, auto) {
    if (held) return 'held'
    if (carried) return 'carried'
    if (this.time - this.hitAt < 0.19) return 'squish'
    if (travel > 1.35) return 'air'
    if (!auto) return 'manual'
    if (this.time < this.until) return this.reaction
    if (this.quiet >= this.napAt) return 'sleep'
    if (this.quiet > this.napAt - 6) return 'yawn'
    if (this.time - this.seen < 1.55) return 'watch'
    if (this.time >= this.next) {
      if (this.plan !== 'rest') {
        this.plan = 'rest'
        this.next = this.time + 2.8 + this.random() * 3.4
      } else {
        const actions =
          this.sleepiness > 0.45
            ? ['listen', 'stretch', 'peek']
            : this.excitement > 0.32
              ? ['delight', 'roll', 'peek']
              : ['listen', 'peek', 'stretch', 'roll', 'delight']
        const pool = actions.filter((x) => x !== this.previous)
        const action = this.count++ === 0 ? 'listen' : pool[Math.floor(this.random() * pool.length)]
        this.previous = this.plan = action
        this.side = this.random() < 0.5 ? -1 : 1
        this.targetX = this.side * (0.42 + 0.49 * this.random())
        this.targetY = 0.72 * this.random() - 0.19
        this.next = this.time + { listen: 2.55, peek: 2.33, stretch: 2.74, roll: 1.74, delight: 1.7 }[action]
      }
    }
    return this.plan
  }

  step(dt, held, flight, auto) {
    this.time += dt
    const travel = flight?.radius ? Math.hypot(flight.vx, flight.vy) / flight.radius : 0
    const carried = !!flight?.grip
    this.quiet = held || carried || travel > 1.35 ? 0 : this.quiet + dt * (1 - 0.22 * this.excitement)
    this.excitement *= Math.exp(-dt / 7)
    this.stress *= Math.exp(-dt / 5.5)
    this.sleepiness = clamp((this.quiet / this.napAt - 0.42) / 0.58)
    const next = this.choose(held, carried, travel, auto)
    this.changed = next !== this.state
    if (this.changed) {
      this.state = next
      this.age = 0
    } else this.age += dt
    return this
  }
}
