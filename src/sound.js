import bank from './foley.flac'
import cues from './cues.json' with { type: 'json' }

const unit = (x) => Math.max(0, Math.min(1, x))
const varied = (rate) => rate * (0.963 + 0.074 * Math.random())
const volume = 0.81

// Decode at the source rate so the loop boundaries stay sample-accurate.
// Prepare clips during first paint, but open a speaker only on interaction.
async function clips() {
  const offline = new OfflineAudioContext(1, 1, 24000)
  const pcm = (await offline.decodeAudioData(bank.buffer)).getChannelData(0)
  const buffers = {}
  for (const [name, [start, size]] of Object.entries(cues)) {
    const b = offline.createBuffer(1, size, offline.sampleRate)
    b.copyToChannel(pcm.subarray(start, start + size), 0)
    buffers[name] = b
  }
  return buffers
}

const prepared = clips().catch(() => null)

export class Sound {
  constructor() {
    prepared.then((buffers) => {
      this.buffers = buffers
    })
  }

  enabled = true
  lastHit = -1
  lastAir = -1
  lastGel = -1
  voiceUntil = -1
  lastVoice = -1
  touch = -1
  taps = 0

  wake() {
    if (!this.enabled) return
    try {
      if (!this.context) this.connect(new AudioContext({ latencyHint: 'interactive' }))
      if (this.context.state === 'suspended' && this.context.resume) this.context.resume().catch(() => {})
    } catch {
      this.enabled = false
    }
  }

  connect(context, output = context.destination) {
    this.context = context
    this.master = context.createGain()
    this.master.gain.value = this.enabled ? volume : 0
    this.pan = context.createStereoPanner()
    this.master.connect(this.pan).connect(output)
  }

  mute(value) {
    this.enabled = !value
    if (value) this.quiet()
    if (this.master) this.master.gain.setTargetAtTime(value ? 0 : volume, this.now(), 0.009)
  }

  now() {
    return this.context.currentTime
  }

  play(name, level, rate = 1, loop = false) {
    if (!this.context || !this.enabled || !this.buffers) return
    const ctx = this.context,
      source = ctx.createBufferSource(),
      gain = ctx.createGain()
    source.buffer = this.buffers[name]
    source.playbackRate.value = rate
    source.loop = loop
    gain.gain.value = level
    source.connect(gain)
    let filter
    if (name === 'rub' && rate < 0.7) {
      filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 1500
      filter.Q.value = 0.3
      gain.connect(filter).connect(this.master)
    } else gain.connect(this.master)
    source.start(this.now())
    return { source, gain: gain.gain, filter }
  }

  // A single voice. A hard landing gets priority over a flight reaction.
  say(name, level, rate, impact = false) {
    if (!this.enabled || !this.buffers || !this.context) return
    const t = this.now()
    if (t - this.lastVoice < (impact ? 0.255 : 0.45) || (!impact && t < this.voiceUntil)) return
    this.fade('vowel')
    if (t < this.voiceUntil) this.fade('voice')
    this.voice = this.play(name, level, varied(rate))
    this.lastVoice = t
    this.voiceUntil = t + this.buffers[name].duration / rate
  }

  poke(eye) {
    this.wake()
    this.play(eye ? 'peep' : 'tap', eye ? 0.17 : 0.3, varied(eye ? 1.23 : 1.36))
    if (eye) this.say('pip', 0.23, 1.26)
    else this.say(['hmm', 'coo', 'giggle'][this.taps++ % 3], 0.25, 1.49)
  }

  mood(i) {
    this.wake()
    this.say(['coo', 'hmm', 'giggle', 'sigh', 'trill'][i], 0.22, [1.25, 1.58, 1.67, 1.13, 1.46][i])
  }

  release(strain, eye) {
    this.fade('vowel')
    if (strain < 0.025) return
    if (this.context) this.lastGel = this.now()
    const k = unit(strain)
    this.play(eye ? 'peep' : 'spring', 0.11 + 0.19 * k, varied((eye ? 1.22 : 1.32) - 0.42 * k))
    this.play('jiggle', 0.12 + 0.18 * k, varied(0.93 + 0.4 * k))
  }

  hit(force, voice) {
    if (!this.enabled || !this.buffers || !this.context || this.now() - this.lastHit < 0.055) return
    this.lastHit = this.lastGel = this.now()
    this.play(
      force > 0.72 ? 'bump' : force > 0.32 ? 'pad' : 'tap',
      0.13 + 0.5 * Math.sqrt(force),
      varied(1.25 - 0.34 * force)
    )
    this.play('gel', 0.1 + 0.32 * force, varied(1.53 - 0.52 * force))
    if (voice) {
      const pitch = { eep: 1.03, mmph: 1.16, ha: 1.19, chuckle: 1.41, whoa: 1.33, huff: 1.52, ah: 1.09 }[
        voice
      ]
      this.say(voice, 0.19 + 0.211 * Math.sqrt(force), pitch || 1.44 - 0.29 * force, true)
    }
  }

  air(speed) {
    if (!this.enabled || !this.buffers || !this.context || speed < 0.17 || this.now() - this.lastAir < 0.34)
      return
    this.lastAir = this.now()
    this.play('air', 0.09 + 0.25 * speed, varied(0.86 + 0.56 * speed))
  }

  fade(key) {
    const node = this[key]
    if (!node) return
    if (key === 'vowel') node.source.playbackRate.setTargetAtTime(1.12, this.now(), 0.033)
    node.gain.setTargetAtTime(0, this.now(), 0.015)
    node.source.stop(this.now() + 0.09)
    this[key] = null
  }

  quiet() {
    this.fade('rub')
    this.fade('vowel')
    this.fade('swish')
  }

  // Pitch comes from the live sampled skin, speed from motion of the grips.
  // The stable middle of a single vowel loops only while a pull is changing.
  stretch(dt, handles, t) {
    let strain = 0,
      travel = 0
    for (const h of handles)
      if (h.world) {
        const { x, y } = h.world,
          a = h.anchor,
          p = h.sample
        strain += Math.hypot(p[0] - a.x, p[1] - a.y, p[2] - a.z)
        travel += Math.hypot(x - (h.px ?? h.base.x), y - (h.py ?? h.base.y))
        h.px = x
        h.py = y
      }
    const moving = unit((travel / Math.max(0.01, dt)) * 0.33)
    if (moving > 0.006) {
      this.touch = t
      this.rub ??= this.play('rub', 0, 1, true)
      this.rub.source.playbackRate.setTargetAtTime(0.74 + 0.72 * unit(strain) + 0.1 * moving, t, 0.035)
      this.rub.gain.setTargetAtTime(0.37 * Math.sqrt(moving), t, 0.014)
      if (strain > 0.04 && !this.vowel && t > this.voiceUntil) {
        this.vowel = this.play('vowel', 0, 1.2, true)
        this.noteTime = t
      }
    }
    if (!handles.length || t - this.touch > 0.05) this.fade('rub')
    if (!this.vowel) return
    const tension = unit(strain / 1.13)
    this.vowel.source.playbackRate.setTargetAtTime(1.14 + 1.17 * Math.sqrt(tension), t, 0.037)
    this.vowel.gain.setTargetAtTime((0.046 + 0.12 * tension + 0.024 * moving) * unit(strain * 8), t, 0.028)
    if (!handles.length || t - this.touch > 0.29 || t - this.noteTime > 1.78) {
      this.fade('vowel')
      this.voiceUntil = t + 0.35
    }
  }

  update(dt, flight, body, mind) {
    if (!this.enabled || !this.buffers || !this.context) return
    const t = this.now(),
      { x, y, vx, vy, radius: r, grip } = flight
    const [l, top, right, bottom] = flight.areas[flight.area]
    const pan = 1.22 * (unit((x - l) / (right - l)) - 0.5)
    if (this.lastPan == null || Math.abs(this.lastPan - pan) > 0.008) {
      this.pan.pan.setTargetAtTime(pan, t, 0.024)
      this.lastPan = pan
    }
    if (mind?.changed && t - this.lastVoice > 2.6 && t - this.lastHit > 1.1) {
      if (mind.state === 'wake') this.say('trill', 0.18, 1.31)
      if (mind.state === 'startle') this.say('eep', 0.17, 1.16)
      if (mind.state === 'sulk') this.say('huff', 0.19, 1.46)
    }
    this.stretch(dt, body.handles, t)
    const speed = grip?.still > 0.08 ? 0 : unit(Math.hypot(vx, vy) / (r * 21))
    if (speed > 0.27 && !(this.lastSpeed > 0.27)) this.air(speed)
    const flying = !grip && speed > 0.32
    if (flying && !this.flying && t - this.lastHit > 0.15) {
      const aheadX = (vx > 0 ? right - x - r : x - l - r) / (Math.abs(vx) || 1)
      const aheadY = (vy > 0 ? bottom - y - r : y - top - r) / (Math.abs(vy) || 1)
      if (Math.min(aheadX, aheadY) > 0.34) this.say(speed > 0.64 ? 'whee' : 'hup', 0.23, 1.25)
    }
    this.flying = flying
    this.lastSpeed = speed

    // A soft layer follows the RMS velocity of the actual particles. Its
    // peaks produce separate gel sounds on squish, recoil and deceleration.
    const v = body.velocity
    let sum = 0
    for (let i = 0; i < v.length; i++) sum += v[i] * v[i]
    const inertia =
      Math.hypot(flight.flowX - (this.fx || 0), flight.flowY - (this.fy || 0)) / Math.max(0.01, dt)
    this.fx = flight.flowX
    this.fy = flight.flowY
    const wobble = unit((Math.sqrt((3 * sum) / v.length) - 0.22) / 2.7 + 0.083 * inertia)
    const swish = unit(speed * 0.72 + wobble * 0.34)
    if (swish > 0.035) {
      this.swish ??= this.play('rub', 0, 0.53, true)
      this.swish.source.playbackRate.setTargetAtTime(0.36 + 0.34 * swish, t, 0.055)
      this.swish.filter.frequency.setTargetAtTime(710 + 1320 * speed, t, 0.04)
      this.swish.gain.setTargetAtTime(0.26 * swish, t, 0.03)
    } else this.fade('swish')
    if (wobble > 0.14 && !(this.lastWobble > 0.14) && t - this.lastGel > 0.215) {
      this.play(speed > 0.28 ? 'jiggle' : 'squeeze', 0.16 + 0.24 * wobble, varied(1.44 - 0.38 * wobble))
      this.lastGel = t
    }
    this.lastWobble = wobble
  }
}
