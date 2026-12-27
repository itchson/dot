// Animation layers in body space. The decision tree can interrupt any one of
// these gestures. Motion.follow carries position and velocity across the cut.
const { sin, cos, exp, min, max } = Math
const pulse = (t, c, w) => exp(-(((t - c) / w) ** 2))
const smooth = (t) => {
  t = max(0, min(1, t))
  return t * t * (3 - 2 * t)
}

export function expression(m, auto, reduced) {
  const t = m.age,
    side = m.side
  const e = {
    x: 0,
    y: 0,
    roll: 0,
    pitch: 0,
    yaw: 0,
    size: 0,
    stretch: 0,
    open: 1,
    width: 0,
    wink: 0,
    curve: 0,
    tilt: 0,
    perk: 0,
    curl: 0,
    sway: 0,
    arch: 0,
  }
  if (reduced) return e
  const onset = smooth(t / 0.21)
  const rise = pulse(t, 0.21, 0.14)
  const idle = auto ? m.sleepiness : 0
  e.open -= 0.32 * idle
  e.perk = -0.39 * idle
  e.pitch = 0.13 * idle
  switch (m.state) {
    case 'held':
    case 'carried':
      e.open = 1.03 + 0.105 * rise
      e.perk = 0.25 * onset
      e.tilt = 0.055 * onset
      break
    case 'air': {
      const after = pulse(m.time - m.hitAt, 0.35, 0.18)
      e.open = 1.12 + 0.18 * after
      e.width = 0.07 + 0.08 * after
      e.perk = -0.15 + 0.65 * after
      e.sway = side * 0.4 * after
      e.tilt = m.stress > 0.67 ? 0.25 : -0.07
      e.curl = 0.24 * m.stress
      break
    }
    case 'squish':
      e.open = 1 - 0.97 * m.impactForce * pulse(t, 0.057, 0.073)
      e.curve = -0.38 * m.impactForce
      e.perk = -m.impactForce * 0.55
      break
    case 'watch':
    case 'listen':
    case 'peek': {
      const watching = m.state === 'watch',
        peeking = m.state === 'peek'
      const lean = watching ? 0.36 : onset * (1 - smooth((t - 1.64) / 0.61))
      const tip = lean * (0.85 + 0.15 * sin(t * 5))
      e.roll = side * (peeking ? 0.24 : 0.135) * tip
      e.y = 0.067 * tip
      e.x = side * 0.08 * tip
      e.yaw = watching ? 0 : (0.29 + 0.45 * m.targetX) * tip
      e.pitch = -0.3 * m.targetY * tip
      e.open = 1 + 0.12 * tip
      e.wink = -side * 0.14 * tip
      e.width = 0.057 * tip
      e.size = (peeking ? 0.12 : 0.034) * tip
      e.sway = side * 0.6 * tip
      e.perk = 0.34 * tip
      break
    }
    case 'hello':
    case 'wake': {
      const wake = m.state === 'wake',
        a = pulse(t, 0.46, 0.21)
      e.y = -0.046 * rise + 0.136 * a
      e.stretch = -0.073 * rise + 0.056 * a
      e.yaw = 0.22 * a
      e.open = 1 - 0.68 * rise + (wake ? 0.22 : 0.09) * a
      e.perk = a - rise * 0.55
      e.curve = 0.89 * rise
      e.arch = -0.65 * a
      break
    }
    case 'stretch': {
      const tall = smooth((t - 0.24) / 0.66) * (1 - smooth((t - 1.69) / 0.55))
      e.stretch = 0.14 * tall - 0.055 * rise
      e.y = 0.093 * tall
      e.roll = side * 0.13 * tall
      e.perk = tall
      e.sway = 0.44 * tall * side
      e.open = 1 - 0.97 * tall
      e.curve = 0.94 * tall
      e.arch = -0.7 * tall
      break
    }
    case 'delight': {
      const hop = pulse(t, 0.41, 0.16) + 0.67 * pulse(t, 0.87, 0.134)
      const dip = rise * 0.7 + pulse(t, 0.66, 0.089) + 0.47 * pulse(t, 1.1, 0.09)
      const smile = smooth(t / 0.19) * (1 - smooth((t - 0.88) / 0.38))
      e.y = 0.18 * hop - 0.056 * dip
      e.stretch = 0.082 * hop - 0.106 * dip
      e.roll = 0.17 * side * smile * sin(8 * t)
      e.perk = 0.86 * hop - 0.8 * dip
      e.arch = 0.55 * smile
      e.sway = 0.47 * side * smile * cos(8 * t)
      e.open = 1 - 0.986 * smile
      e.curve = 1.12 * smile
      e.width = 0.13 * smile
      break
    }
    case 'startle':
    case 'surprise': {
      const scared = m.state === 'startle'
      const alert = pulse(t, 0.24, 0.239)
      const recoil = scared ? alert : alert * 0.55
      const tuck = scared ? pulse(t, 0.56, 0.163) : 0
      e.x = -side * 0.094 * recoil
      e.y = 0.089 * recoil - 0.059 * tuck
      e.roll = side * (0.13 + 0.056 * sin(39 * t)) * recoil
      e.open = 1 + 0.255 * alert - 0.89 * tuck
      e.width = 0.19 * alert
      e.tilt = -0.095 * alert + 0.17 * tuck
      e.curve = -0.81 * tuck
      e.sway = -0.72 * side * recoil
      e.stretch = 0.09 * recoil - 0.09 * tuck
      e.size = -0.119 * recoil
      e.perk = 0.78 * alert - 0.86 * tuck
      e.curl = -0.68 * recoil
      break
    }
    case 'sulk': {
      const droop = onset * (1 - smooth((t - 1.83) / 0.84))
      e.pitch = 0.29 * droop
      e.roll = 0.106 * side * droop
      e.y = -0.085 * droop
      e.yaw = -0.22 * side * droop
      e.stretch = -0.082 * droop
      e.open = 1 - 0.65 * droop
      e.width = 0.105 * droop
      e.tilt = 0.386 * droop
      e.curve = -0.64 * droop
      e.perk = -0.85 * droop
      e.curl = 0.72 * droop
      e.arch = -0.52 * droop
      break
    }
    case 'yawn': {
      const yawn = pulse(t, 2.3, 0.99)
      e.open = 1 - 0.48 * smooth(t / 2) - 0.52 * yawn - 0.52 * smooth((t - 4) / 2)
      e.stretch = 0.098 * yawn - 0.061 * smooth((t - 3) / 2)
      e.pitch = 0.17 - 0.36 * yawn
      e.curve = -(1 - e.open)
      e.y = -0.052 + 0.081 * yawn
      e.roll = 0.15 * smooth(t / 4)
      e.perk = -0.63 + 0.83 * yawn
      e.curl = 0.44 * smooth(t / 4)
      break
    }
    case 'sleep': {
      const dream = pulse(t % 13.4, 7.46, 0.204)
      e.pitch = 0
      e.perk = -0.61 + 0.32 * dream
      e.sway = side * 0.36 * dream
      e.arch = -0.23
      e.roll = 0.025 * sin(t * 0.83)
      e.curl = 0.47 + 0.12 * sin(t * 1.38)
      break
    }
  }
  return e
}
